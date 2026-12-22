/**
 * Opens the function editor on one kind of function of a grid's cells, such as their styles.
 *
 * @param {string} parameterSet - The set of parameters the functions are given.
 * @param {string} newFunctionTemplate - The code the editor starts with where there is no function.
 */
Ren.CellFunctionEditor = (parameterSet, newFunctionTemplate) => {

    /**
     * @param {Function} setFunction - (code), called as the code is saved.
     * @param {Function} restoreFunction - Puts back the original function(s).  Template parameter
     *     changes are applied to the grid as they are made, so Cancel calls this.
     * @param {object} tabularData - The grid's data, whose columns the editor suggests.
     */
    const open = (title, originalFunction, setFunction, restoreFunction, tabularData) => {

        Ren.Messages.Requests.functionEditorWindow.notify(
            () => originalFunction || newFunctionTemplate,
            setFunction,
            null,
            null,
            {
                centred: true,
                parameterSet,
                title,
                restoreFunction,
                autoComplete: { tabularData }
            }
        );
    };

    return {
        open
    };
};
