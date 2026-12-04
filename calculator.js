const OPERATORS = new Set(['+', '-', '*', '/']);

/**
 * Tokenizes an arithmetic expression string into numbers and operators.
 * @param {string} expr
 * @returns {Array<{type: 'number'|'op', value: string}>}
 */
function tokenize(expr) {
    const tokens = [];
    let i = 0;

    while (i < expr.length) {
        const ch = expr[i];

        if (ch === ' ') {
            i += 1;
            continue;
        }

        if (OPERATORS.has(ch)) {
            tokens.push({ type: 'op', value: ch });
            i += 1;
            continue;
        }

        if ((ch >= '0' && ch <= '9') || ch === '.') {
            let numStr = '';
            let dotCount = 0;

            while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
                if (expr[i] === '.') {
                    dotCount += 1;
                    if (dotCount > 1) {
                        throw new Error('Invalid number');
                    }
                }
                numStr += expr[i];
                i += 1;
            }

            if (numStr === '.') {
                throw new Error('Invalid number');
            }

            if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
                let expIdx = i + 1;
                if (expIdx < expr.length && (expr[expIdx] === '+' || expr[expIdx] === '-')) {
                    expIdx += 1;
                }
                const digitStart = expIdx;
                while (expIdx < expr.length && expr[expIdx] >= '0' && expr[expIdx] <= '9') {
                    expIdx += 1;
                }
                if (expIdx > digitStart) {
                    numStr += expr.slice(i, expIdx);
                    i = expIdx;
                }
            }

            tokens.push({ type: 'number', value: numStr });
            continue;
        }

        throw new Error(`Unexpected character: ${ch}`);
    }

    return tokens;
}

/**
 * Safely evaluates an arithmetic expression supporting +, -, *, / and unary minus.
 * @param {string} expr
 * @returns {number}
 */
function evaluateExpression(expr) {
    const tokens = tokenize(expr);
    if (tokens.length === 0) {
        throw new Error('Empty expression');
    }

    let pos = 0;

    function peek() {
        return tokens[pos];
    }

    function consume() {
        const token = tokens[pos];
        pos += 1;
        return token;
    }

    function parseFactor() {
        const token = peek();
        if (!token) {
            throw new Error('Unexpected end of expression');
        }

        if (token.type === 'op' && token.value === '-') {
            consume();
            return -parseFactor();
        }

        if (token.type === 'number') {
            consume();
            return Number(token.value);
        }

        throw new Error('Expected number');
    }

    function parseTerm() {
        let value = parseFactor();

        while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
            const op = consume().value;
            const right = parseFactor();

            if (op === '*') {
                value *= right;
            } else {
                if (right === 0) {
                    throw new Error('Division by zero');
                }
                value /= right;
            }
        }

        return value;
    }

    function parseExpr() {
        let value = parseTerm();

        while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
            const op = consume().value;
            const right = parseTerm();
            value = op === '+' ? value + right : value - right;
        }

        return value;
    }

    const result = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(result)) {
        throw new Error('Invalid expression');
    }

    return result;
}

/**
 * Formats a finite number while avoiding IEEE-754 precision artifacts (e.g. 0.1 + 0.2).
 * @param {number} value
 * @returns {string}
 */
function formatNumber(value) {
    const normalized = Math.abs(value) === 0 ? 0 : Number(value.toPrecision(12));
    return normalized.toString();
}

/**
 * Creates a calculator state controller.
 * @param {(text: string) => void} onDisplayChange
 */
function createCalculator(onDisplayChange) {
    let expression = '';
    let justEvaluated = false;
    let hasError = false;

    function updateDisplay(text) {
        onDisplayChange(text);
    }

    function clear() {
        expression = '';
        justEvaluated = false;
        hasError = false;
        updateDisplay('');
    }

    function getCurrentNumberSegment() {
        let idx = expression.length - 1;
        while (idx >= 0) {
            if (OPERATORS.has(expression[idx])) {
                const prev = expression[idx - 1];
                if ((expression[idx] === '+' || expression[idx] === '-') && (prev === 'e' || prev === 'E')) {
                    idx -= 1;
                    continue;
                }
                break;
            }
            idx -= 1;
        }
        return expression.slice(idx + 1);
    }

    function handleOperator(op) {
        if (hasError) {
            hasError = false;
            expression = '';
        }
        justEvaluated = false;

        if (expression === '') {
            if (op === '-') {
                expression = '-';
                updateDisplay(expression);
            }
            return;
        }

        if (expression === '-') {
            return;
        }

        const lastChar = expression[expression.length - 1];
        if (OPERATORS.has(lastChar)) {
            if (op === '-' && (lastChar === '*' || lastChar === '/')) {
                expression += '-';
            } else {
                // Replace any trailing operators (e.g. "*-" -> "+")
                let end = expression.length;
                while (end > 0 && OPERATORS.has(expression[end - 1])) {
                    end -= 1;
                }
                if (end === 0) {
                    expression = op === '-' ? '-' : '';
                } else {
                    expression = expression.slice(0, end) + op;
                }
            }
            updateDisplay(expression);
            return;
        }

        expression += op;
        updateDisplay(expression);
    }

    function handleDecimal() {
        if (hasError || justEvaluated) {
            expression = '0.';
            justEvaluated = false;
            hasError = false;
            updateDisplay(expression);
            return;
        }

        const segment = getCurrentNumberSegment();
        if (segment.includes('.')) {
            return;
        }

        expression += segment === '' ? '0.' : '.';
        updateDisplay(expression);
    }

    function handleDigit(digit) {
        if (hasError || justEvaluated) {
            expression = digit;
            justEvaluated = false;
            hasError = false;
            updateDisplay(expression);
            return;
        }

        const segment = getCurrentNumberSegment();
        if (segment === '0') {
            expression = expression.slice(0, -1) + digit;
        } else {
            expression += digit;
        }

        updateDisplay(expression);
    }

    function handleBackspace() {
        if (hasError || justEvaluated) {
            clear();
            return;
        }

        expression = expression.slice(0, -1);
        updateDisplay(expression);
    }

    function evaluate() {
        if (!expression || hasError) {
            return;
        }

        try {
            const result = evaluateExpression(expression);
            const formatted = formatNumber(result);
            expression = formatted;
            justEvaluated = true;
            hasError = false;
            updateDisplay(formatted);
        } catch {
            expression = '';
            justEvaluated = false;
            hasError = true;
            updateDisplay('Error');
        }
    }

    function handleInput(value) {
        if (value === 'CLEAR') {
            clear();
        } else if (value === 'BACKSPACE') {
            handleBackspace();
        } else if (value === '=') {
            evaluate();
        } else if (OPERATORS.has(value)) {
            handleOperator(value);
        } else if (value === '.') {
            handleDecimal();
        } else if (value >= '0' && value <= '9' && value.length === 1) {
            handleDigit(value);
        }
    }

    return {
        handleInput,
        getExpression: () => expression,
    };
}

if (typeof document !== 'undefined') {
    const buttons = document.querySelectorAll('.buttons button');
    const screenDisplay = document.querySelector('.screen');

    if (screenDisplay) {
        const calculator = createCalculator((text) => {
            screenDisplay.textContent = text;
            screenDisplay.scrollLeft = screenDisplay.scrollWidth;
        });

        buttons.forEach((button) => {
            button.addEventListener('click', () => {
                calculator.handleInput(button.textContent.trim());
            });
        });

        document.addEventListener('keydown', (event) => {
            const { key } = event;
            if ((key >= '0' && key <= '9') || key === '.' || OPERATORS.has(key)) {
                event.preventDefault();
                calculator.handleInput(key);
            } else if (key === 'Enter' || key === '=') {
                event.preventDefault();
                calculator.handleInput('=');
            } else if (key === 'Backspace') {
                event.preventDefault();
                calculator.handleInput('BACKSPACE');
            } else if (key === 'Escape' || key.toLowerCase() === 'c') {
                event.preventDefault();
                calculator.handleInput('CLEAR');
            }
        });
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { evaluateExpression, formatNumber, createCalculator };
}
