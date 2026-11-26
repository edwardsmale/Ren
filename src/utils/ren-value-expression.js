/**
 * Compiles a typed condition on a number, such as "value != 0" or "value * value < 100", into a
 * test, without eval.  The token value stands for the number tested.  A condition may use:
 *
 *     numbers                 0, 2.5, 1e3
 *     arithmetic              + - * / % ^ and brackets, ^ raising to a power
 *     comparisons             < <= > >= = == != <>, chained as in 0 < value < 10
 *     logic                   and or not, or && || !
 *     functions               abs, round, floor, ceil, sqrt, min, max
 *
 * Names are matched ignoring case.  A condition must come out true or false, so "value" alone is
 * refused rather than read as "value is not 0".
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

    // Longest first, so "<=" is read as one token rather than "<" then "=".
    const SYMBOLS = [
        "<=", ">=", "==", "!=", "<>", "&&", "||",
        "<", ">", "=", "!", "+", "-", "*", "/", "%", "^", "(", ")", ","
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

    // Splits a condition into numbers, names and symbols, each with the text it was read from.
    const tokenise = (text) => {

        const tokens = [];
        let index = 0;

        while (index < text.length) {

            const char = text[index];

            if (/\s/.test(char)) {

                index++;
                continue;
            }

            const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(text.slice(index));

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

    // Parses the tokens by recursive descent into nodes of { evaluate(value), isCondition }, the
    // loosest binding rule first.
    const parse = (tokens) => {

        let position = 0;

        const peek = () => tokens[position];

        const isSymbol = (symbol) => peek().kind === "symbol" && peek().symbol === symbol;

        const take = () => tokens[position++];

        const expect = (symbol) => {

            if (!isSymbol(symbol)) fail("Expected \"" + symbol + "\" but found " + describe(peek()));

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
                    evaluate: value => leftNode.evaluate(value) || right.evaluate(value),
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
                    evaluate: value => leftNode.evaluate(value) && right.evaluate(value),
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

            return { evaluate: value => !operand.evaluate(value), isCondition: true };
        };

        // A chain such as a < b < c holds where each neighbouring pair does.
        const parseComparison = () => {

            const first = parseAdditive();
            const operands = [first];
            const comparisons = [];

            while (peek().kind === "symbol" && COMPARISONS[peek().symbol]) {

                const token = take();
                const operand = parseAdditive();

                requireNumber(operands[operands.length - 1], token.text);
                requireNumber(operand, token.text);

                comparisons.push(COMPARISONS[token.symbol]);
                operands.push(operand);
            }

            if (comparisons.length === 0) return first;

            const evaluate = (value) => {

                let left = operands[0].evaluate(value);

                for (let i = 0; i < comparisons.length; i++) {

                    const right = operands[i + 1].evaluate(value);

                    if (!comparisons[i](left, right)) return false;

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
                    evaluate: value => apply(leftNode.evaluate(value), right.evaluate(value)),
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

            if (token.symbol === "+") return operand;

            return { evaluate: value => -operand.evaluate(value), isCondition: false };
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
                evaluate: value => Math.pow(base.evaluate(value), exponent.evaluate(value)),
                isCondition: false
            };
        };

        const parsePrimary = () => {

            const token = peek();

            if (token.kind === "number") {

                take();

                const number = token.value;

                return { evaluate: () => number, isCondition: false };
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

        const parseName = () => {

            const token = take();

            if (token.name === "value") return { evaluate: value => value, isCondition: false };

            const func = FUNCTIONS[token.name];

            if (!func) fail("\"" + token.text + "\" isn't known: use value for the value tested");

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

                fail(token.name + " takes " + func.arity + " number" + (func.arity === 1 ? "" : "s"));
            }

            return {
                evaluate: value => func.apply(
                    args[0].evaluate(value),
                    args.length > 1 ? args[1].evaluate(value) : undefined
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
     * Compiles a condition into test(value), true where a number meets it, or gets the error found
     * in it.
     *
     * @returns {{ test: ?function(number): boolean, error: ?string }}
     */
    const compile = (text) => {

        try {

            const tokens = tokenise(String(text ?? ""));

            if (tokens.length === 1) fail("Enter a condition, such as value > 0");

            const root = parse(tokens);

            return { test: value => !!root.evaluate(value), error: null };
        }
        catch (error) {

            if (!error.isValueExpressionError) throw error;

            return { test: null, error: error.message };
        }
    };

    return {
        compile
    };
})();
