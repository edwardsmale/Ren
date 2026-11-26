/**
 * Compiles a typed condition on a number, such as "value != 0" or "value * value < 100", into a
 * test, without eval.  The token value stands for the number tested.  A condition may use:
 *
 *     numbers                 0, 2.5, 1e3
 *     text                    "Paper" or 'Paper'
 *     the row's other values  rowVals.Qty or rowVals["Order Qty"], by column heading or ID
 *     arithmetic              + - * / % ^ and brackets, ^ raising to a power
 *     comparisons             < <= > >= = == != <>, chained as in 0 < value < 10
 *     logic                   and or not, or && || !
 *     functions               abs, round, floor, ceil, sqrt, min, max
 *
 * Names other than columns' are matched ignoring case.  A condition must come out true or false, so
 * "value" alone is refused rather than read as "value is not 0".  A row's value reads as a number
 * where it holds one, as null where it is blank, and otherwise as text.  Text and null compare only
 * as equal or not, besides text with text, and arithmetic on either gives no number.
 */
Ren.ValueExpression = (() => {

    const FUNCTIONS = {
        abs: { arity: 1, apply: Math.abs },
        round: { arity: 1, apply: Math.round },
        floor: { arity: 1, apply: Math.floor },
        ceil: { arity: 1, apply: Math.ceil },
        sqrt: { arity: 1, apply: Math.sqrt },
        min: { arity: 2, apply: Math.min },
        max: { arity: 2, apply: Math.max }
    };

    const ROW_VALUES_NAME = "rowvals";

    // Longest first, so "<=" is read as one token rather than "<" then "=".
    const SYMBOLS = [
        "<=", ">=", "==", "!=", "<>", "&&", "||",
        "<", ">", "=", "!", "+", "-", "*", "/", "%", "^", "(", ")", ",", ".", "[", "]"
    ];

    const WORD_SYMBOLS = { and: "&&", or: "||", not: "!" };

    const COMPARISONS = {
        "<": (a, b) => a < b,
        "<=": (a, b) => a <= b,
        ">": (a, b) => a > b,
        ">=": (a, b) => a >= b,
        "=": (a, b) => a === b,
        "==": (a, b) => a === b,
        "!=": (a, b) => a !== b,
        "<>": (a, b) => a !== b
    };

    const EQUALITIES = { "=": true, "==": true, "!=": true, "<>": true };

    const ARITHMETIC = {
        "+": (a, b) => a + b,
        "-": (a, b) => a - b,
        "*": (a, b) => a * b,
        "/": (a, b) => a / b,
        "%": (a, b) => a % b
    };

    const fail = (message) => {

        const error = new Error(message);

        error.isValueExpressionError = true;

        throw error;
    };

    const describe = (token) => token.kind === "end" ? "the end" : "\"" + token.text + "\"";

    const asNumber = (operand) => typeof operand === "number" ? operand : NaN;

    // Reads a row's value as a number where it holds one, null where it is blank, else as text.
    const readCell = (cell) => {

        if (cell === null || cell === undefined) return null;
        if (typeof cell === "number") return cell;
        if (typeof cell === "boolean") return cell ? 1 : 0;

        const text = String(cell).trim();

        if (text === "") return null;

        const number = Number(text);

        return isNaN(number) ? text : number;
    };

    // Numbers compare as numbers and text as text, ordinally.  Otherwise only equality holds.
    const compareOperands = (symbol, a, b) => {

        if (typeof a === typeof b && a !== null) return COMPARISONS[symbol](a, b);

        if (EQUALITIES[symbol]) return COMPARISONS[symbol](a, b);

        return false;
    };

    // Splits a condition into numbers, text, names and symbols, each with the text it was read
    // from.
    const tokenise = (text) => {

        const tokens = [];
        let index = 0;

        while (index < text.length) {

            const char = text[index];

            if (/\s/.test(char)) {

                index++;
                continue;
            }

            if (char === "\"" || char === "'") {

                let end = index + 1;
                let value = "";

                while (end < text.length && text[end] !== char) {

                    if (text[end] === "\\" && end + 1 < text.length) end++;

                    value += text[end];
                    end++;
                }

                if (end >= text.length) fail("Text starting " + char + " isn't closed");

                tokens.push({ kind: "text", text: text.slice(index, end + 1), value });
                index = end + 1;
                continue;
            }

            // Straight after a name, as in rowVals.1, a dot reads the name's member, not a number.
            const isAfterName = tokens.length > 0 && tokens[tokens.length - 1].kind === "name";
            const number = char === "." && isAfterName
                ? null
                : /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(text.slice(index));

            if (number) {

                tokens.push({ kind: "number", text: number[0], value: parseFloat(number[0]) });
                index += number[0].length;
                continue;
            }

            const name = /^[a-z_][a-z0-9_]*/i.exec(text.slice(index));

            if (name) {

                const word = name[0].toLowerCase();
                const symbol = WORD_SYMBOLS[word];

                tokens.push(symbol
                    ? { kind: "symbol", text: name[0], symbol }
                    : { kind: "name", text: name[0], name: word });

                index += name[0].length;
                continue;
            }

            let matched = null;

            for (let i = 0; i < SYMBOLS.length && !matched; i++) {
                if (text.startsWith(SYMBOLS[i], index)) matched = SYMBOLS[i];
            }

            if (!matched) fail("\"" + char + "\" isn't understood");

            tokens.push({ kind: "symbol", text: matched, symbol: matched });
            index += matched.length;
        }

        tokens.push({ kind: "end", text: "" });

        return tokens;
    };

    // Parses the tokens by recursive descent into nodes of { evaluate(value, rowVals), isCondition
    // }, the loosest binding rule first, noting in columns each column of rowVals read.
    const parse = (tokens, columns) => {

        let position = 0;

        const peek = () => tokens[position];

        const isSymbol = (symbol) => peek().kind === "symbol" && peek().symbol === symbol;

        const take = () => tokens[position++];

        const expect = (symbol) => {

            if (!isSymbol(symbol)) {
                fail("Expected \"" + symbol + "\" but found " + describe(peek()));
            }

            take();
        };

        const requireCondition = (node, symbol) => {

            if (!node.isCondition) fail("\"" + symbol + "\" needs a comparison either side of it");
        };

        const requireNumber = (node, symbol) => {

            if (node.isCondition) fail("\"" + symbol + "\" can't be applied to a comparison");
        };

        const parseOr = () => {

            let left = parseAnd();

            while (isSymbol("||")) {

                const symbol = take().text;
                const right = parseAnd();

                requireCondition(left, symbol);
                requireCondition(right, symbol);

                const leftNode = left;

                left = {
                    evaluate: (value, rowVals) =>
                        leftNode.evaluate(value, rowVals) || right.evaluate(value, rowVals),
                    isCondition: true
                };
            }

            return left;
        };

        const parseAnd = () => {

            let left = parseNot();

            while (isSymbol("&&")) {

                const symbol = take().text;
                const right = parseNot();

                requireCondition(left, symbol);
                requireCondition(right, symbol);

                const leftNode = left;

                left = {
                    evaluate: (value, rowVals) =>
                        leftNode.evaluate(value, rowVals) && right.evaluate(value, rowVals),
                    isCondition: true
                };
            }

            return left;
        };

        const parseNot = () => {

            if (!isSymbol("!")) return parseComparison();

            const symbol = take().text;
            const operand = parseNot();

            if (!operand.isCondition) fail("\"" + symbol + "\" needs a comparison after it");

            return {
                evaluate: (value, rowVals) => !operand.evaluate(value, rowVals),
                isCondition: true
            };
        };

        // A chain such as a < b < c holds where each neighbouring pair does.
        const parseComparison = () => {

            const first = parseAdditive();
            const operands = [first];
            const symbols = [];

            while (peek().kind === "symbol" && COMPARISONS[peek().symbol]) {

                const token = take();
                const operand = parseAdditive();

                requireNumber(operands[operands.length - 1], token.text);
                requireNumber(operand, token.text);

                symbols.push(token.symbol);
                operands.push(operand);
            }

            if (symbols.length === 0) return first;

            const evaluate = (value, rowVals) => {

                let left = operands[0].evaluate(value, rowVals);

                for (let i = 0; i < symbols.length; i++) {

                    const right = operands[i + 1].evaluate(value, rowVals);

                    if (!compareOperands(symbols[i], left, right)) return false;

                    left = right;
                }

                return true;
            };

            return { evaluate, isCondition: true };
        };

        const parseArithmetic = (symbols, parseOperand) => {

            let left = parseOperand();

            while (peek().kind === "symbol" && symbols.indexOf(peek().symbol) !== -1) {

                const token = take();
                const right = parseOperand();

                requireNumber(left, token.text);
                requireNumber(right, token.text);

                const leftNode = left;
                const apply = ARITHMETIC[token.symbol];

                left = {
                    evaluate: (value, rowVals) => apply(
                        asNumber(leftNode.evaluate(value, rowVals)),
                        asNumber(right.evaluate(value, rowVals))
                    ),
                    isCondition: false
                };
            }

            return left;
        };

        const parseAdditive = () => parseArithmetic(["+", "-"], parseMultiplicative);

        const parseMultiplicative = () => parseArithmetic(["*", "/", "%"], parseUnary);

        const parseUnary = () => {

            if (!isSymbol("-") && !isSymbol("+")) return parsePower();

            const token = take();
            const operand = parseUnary();

            requireNumber(operand, token.text);

            return {
                evaluate: token.symbol === "+"
                    ? (value, rowVals) => asNumber(operand.evaluate(value, rowVals))
                    : (value, rowVals) => -asNumber(operand.evaluate(value, rowVals)),
                isCondition: false
            };
        };

        // Binds tighter than a sign, so -value^2 is -(value^2), and to the right, so 2^3^2 is
        // 2^(3^2).
        const parsePower = () => {

            const base = parsePrimary();

            if (!isSymbol("^")) return base;

            take();

            const exponent = parseUnary();

            requireNumber(base, "^");
            requireNumber(exponent, "^");

            return {
                evaluate: (value, rowVals) => Math.pow(
                    asNumber(base.evaluate(value, rowVals)),
                    asNumber(exponent.evaluate(value, rowVals))
                ),
                isCondition: false
            };
        };

        const parsePrimary = () => {

            const token = peek();

            if (token.kind === "number" || token.kind === "text") {

                take();

                const constant = token.value;

                return { evaluate: () => constant, isCondition: false };
            }

            if (token.kind === "name") return parseName();

            if (isSymbol("(")) {

                take();

                const inner = parseOr();

                expect(")");

                return inner;
            }

            return fail("Expected a number or value but found " + describe(token));
        };

        // Reads the column after rowVals, as .Name or ["Name"].
        const parseColumn = () => {

            let column;

            if (isSymbol(".")) {

                take();

                const token = take();

                // A word such as "and" is a column's name here rather than logic.
                const isWord = token.kind === "name" ||
                    (token.kind === "symbol" && /^[a-z_]/i.test(token.text));

                if (!isWord) {
                    fail("Expected a column after \"rowVals.\" but found " + describe(token));
                }

                column = token.text;
            }
            else if (isSymbol("[")) {

                take();

                const token = take();

                if (token.kind !== "text") {

                    fail("Expected a column in quotes after \"rowVals[\" but found "
                        + describe(token));
                }

                expect("]");

                column = token.value;
            }
            else {

                fail("Follow rowVals with a column, as in rowVals.Qty or rowVals[\"Order Qty\"]");
            }

            if (columns.indexOf(column) === -1) columns.push(column);

            return {
                evaluate: (value, rowVals) => rowVals ? readCell(rowVals[column]) : null,
                isCondition: false
            };
        };

        const parseName = () => {

            const token = take();

            if (token.name === "value") {
                return { evaluate: value => value, isCondition: false };
            }

            if (token.name === ROW_VALUES_NAME) return parseColumn();

            const func = FUNCTIONS[token.name];

            if (!func) {
                fail("\"" + token.text + "\" isn't known: use value for the value tested");
            }

            expect("(");

            const args = [];

            while (!isSymbol(")")) {

                if (args.length > 0) expect(",");

                const arg = parseOr();

                requireNumber(arg, token.text);
                args.push(arg);
            }

            take();

            if (args.length !== func.arity) {

                const plural = func.arity === 1 ? "" : "s";

                fail(token.name + " takes " + func.arity + " number" + plural);
            }

            return {
                evaluate: (value, rowVals) => func.apply(
                    asNumber(args[0].evaluate(value, rowVals)),
                    args.length > 1 ? asNumber(args[1].evaluate(value, rowVals)) : undefined
                ),
                isCondition: false
            };
        };

        const root = parseOr();

        if (peek().kind !== "end") fail("Didn't expect " + describe(peek()));

        if (!root.isCondition) fail("Compare value with something, as in value > 0");

        return root;
    };

    /**
     * Compiles a condition into test(value, rowVals), true where a number meets it, rowVals holding
     * the row's values by column, or gets the error found in it.  columns names each column the
     * condition reads from rowVals, as typed.
     *
     * @returns {{ test: ?function(number, ?Object): boolean, columns: string[], error: ?string }}
     */
    const compile = (text) => {

        try {

            const tokens = tokenise(String(text ?? ""));

            if (tokens.length === 1) fail("Enter a condition, such as value > 0");

            const columns = [];
            const root = parse(tokens, columns);

            return {
                test: (value, rowVals) => !!root.evaluate(value, rowVals),
                columns,
                error: null
            };
        }
        catch (error) {

            if (!error.isValueExpressionError) throw error;

            return { test: null, columns: [], error: error.message };
        }
    };

    return {
        compile
    };
})();
