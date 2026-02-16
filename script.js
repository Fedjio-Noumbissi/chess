const boardElement = document.getElementById('board');
const statusElement = document.getElementById('status');
const resetBtn = document.getElementById('reset-btn');

const BOARD_SIZE = 8;
const PIECES = {
    white: {
        king: '♔', queen: '♕', rook: '♖', bishop: '♗', knight: '♘', pawn: '♙'
    },
    black: {
        king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟'
    }
};

// Initial board state (FEN-like or 2D array)
// Using a 2D array for easier logic initially. 
// null = empty, 'wP' = white pawn, 'bK' = black king, etc.
// Game State extensions
let castlingRights = {
    white: { kingSide: true, queenSide: true },
    black: { kingSide: true, queenSide: true }
};
let enPassantTarget = null; // {row, col} where a pawn can move to capture en passant
let boardState = [];
let currentPlayer = 'white';
let selectedSquare = null;
let lastMove = null;

function initGame() {
    createBoard();
    setupInitialPosition();
    renderBoard();
    updateStatus();

    resetBtn.addEventListener('click', resetGame);
}

function createBoard() {
    boardElement.innerHTML = '';
    for (let row = 0; row < BOARD_SIZE; row++) {
        for (let col = 0; col < BOARD_SIZE; col++) {
            const square = document.createElement('div');
            square.classList.add('square');
            // Checkboard pattern: (row + col) is even => light, odd => dark
            if ((row + col) % 2 === 0) {
                square.classList.add('light');
            } else {
                square.classList.add('dark');
            }
            square.dataset.row = row;
            square.dataset.col = col;
            square.addEventListener('click', handleSquareClick);
            boardElement.appendChild(square);
        }
    }
}

function setupInitialPosition() {
    // 0 is top (Black), 7 is bottom (White)
    boardState = [
        ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
        ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
        ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR']
    ];
    currentPlayer = 'white';
    selectedSquare = null;
    castlingRights = {
        white: { kingSide: true, queenSide: true },
        black: { kingSide: true, queenSide: true }
    };
    enPassantTarget = null;
    lastMove = null; // { from: {row, col}, to: {row, col} }
}

// Piece movement offsets
const KNIGHT_MOVES = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1]
];
const KING_MOVES = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1]
];

function isValidPos(row, col) {
    return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function isOpponent(sourcePiece, targetPiece) {
    if (!targetPiece) return false;
    return sourcePiece[0] !== targetPiece[0];
}

function getPseudoValidMoves(row, col, board = boardState) {
    const piece = board[row][col];
    if (!piece) return [];

    const color = piece[0] === 'w' ? 'white' : 'black'; // expanded for clarity
    const type = piece[1];
    const moves = [];

    // Helper to add move if valid
    const addMove = (r, c) => {
        if (isValidPos(r, c)) {
            const target = board[r][c];
            if (!target || isOpponent(piece, target)) {
                moves.push({ row: r, col: c });
                return !!target;
            }
        }
        return true;
    };

    if (type === 'P') { // Pawn
        const direction = color === 'white' ? -1 : 1;
        const startRow = color === 'white' ? 6 : 1;

        // Move forward 1
        if (isValidPos(row + direction, col) && !board[row + direction][col]) {
            moves.push({ row: row + direction, col: col });

            // Move forward 2 (first move)
            if (row === startRow && !board[row + direction * 2][col] && !board[row + direction][col]) {
                moves.push({ row: row + direction * 2, col: col });
            }
        }

        // Captures
        [[direction, -1], [direction, 1]].forEach(([dr, dc]) => {
            const r = row + dr;
            const c = col + dc;
            if (isValidPos(r, c)) {
                const target = board[r][c];
                if (target && isOpponent(piece, target)) {
                    moves.push({ row: r, col: c });
                }
                // En Passant
                if (enPassantTarget && enPassantTarget.row === r && enPassantTarget.col === c) {
                    // Check if it's really our move to capture (correct rank)
                    // Actually enPassantTarget is set to the square BEHIND component pawn.
                    // So we just move there.
                    moves.push({ row: r, col: c, isEnPassant: true });
                }
            }
        });
    }
    else if (type === 'N') { // Knight
        KNIGHT_MOVES.forEach(([dr, dc]) => {
            const r = row + dr;
            const c = col + dc;
            if (isValidPos(r, c)) {
                const target = board[r][c];
                if (!target || isOpponent(piece, target)) {
                    moves.push({ row: r, col: c });
                }
            }
        });
    }
    else if (type === 'K') { // King (basic moves + castling)
        KING_MOVES.forEach(([dr, dc]) => {
            const r = row + dr;
            const c = col + dc;
            if (isValidPos(r, c)) {
                const target = board[r][c];
                if (!target || isOpponent(piece, target)) {
                    moves.push({ row: r, col: c });
                }
            }
        });

        // Castling
        // Only check basics here (rights + empty space). Safety checked in getValidMoves or specifically here.
        // Standard: King cannot castle OUT of check, THROUGH check, or INTO check.
        // We will add the candidates here, and logic in filter will handle "Into Check".
        // "Out of check" and "Through check" need correct handling.

        if (board === boardState) { // Only checking real board for castling rights logic
            // We need to know if we are currently in check to allow castling start?
            // calculate current check state? Or let the filter handle it?
            // Filter handles "End in check". 
            // Logic: If in check, cannot castle. 
            // Logic: If pass through check, cannot castle.

            // Let's rely on `isInCheck` for the "currently in check"
            const myKingPos = { row, col };
            const opponent = color === 'white' ? 'black' : 'white';
            if (!isSquareUnderAttack(row, col, opponent, board)) {
                const rights = castlingRights[color];
                const rowIdx = row; // Should be 0 or 7

                // King Side
                if (rights.kingSide) {
                    if (!board[rowIdx][5] && !board[rowIdx][6] && board[rowIdx][7] === color[0] + 'R') { // Check for rook
                        // Check pass-through square (5) and landing square (6)
                        if (!isSquareUnderAttack(rowIdx, 5, opponent, board) && !isSquareUnderAttack(rowIdx, 6, opponent, board)) {
                            moves.push({ row: rowIdx, col: 6, isCastling: 'king' });
                        }
                    }
                }
                // Queen Side
                if (rights.queenSide) {
                    if (!board[rowIdx][3] && !board[rowIdx][2] && !board[rowIdx][1] && board[rowIdx][0] === color[0] + 'R') { // Check for rook
                        // Check pass-through square (3) and landing square (2)
                        if (!isSquareUnderAttack(rowIdx, 3, opponent, board) && !isSquareUnderAttack(rowIdx, 2, opponent, board)) {
                            moves.push({ row: rowIdx, col: 2, isCastling: 'queen' });
                        }
                    }
                }
            }
        }
    }
    else { // Sliding pieces (Rook, Bishop, Queen)
        const directions = [];
        if (type === 'R' || type === 'Q') {
            directions.push([-1, 0], [1, 0], [0, -1], [0, 1]); // Orthogonal
        }
        if (type === 'B' || type === 'Q') {
            directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]); // Diagonal
        }

        directions.forEach(([dr, dc]) => {
            for (let i = 1; i < BOARD_SIZE; i++) {
                const r = row + dr * i;
                const c = col + dc * i;
                if (!isValidPos(r, c)) break;

                const target = board[r][c];
                if (!target) {
                    moves.push({ row: r, col: c });
                } else {
                    if (isOpponent(piece, target)) {
                        moves.push({ row: r, col: c }); // Capture
                    }
                    break; // Blocked
                }
            }
        });
    }

    return moves;
}

function findKing(color, board) {
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === color[0] + 'K') {
                return { row: r, col: c };
            }
        }
    }
    return null;
}

function isSquareUnderAttack(r, c, attackerColor, board) {
    // Check all opponent pieces to see if they can attack (r, c)
    // Optimization: Reverse check. Pretend (r,c) is a Super-Piece (Queen+Knight) and see if it hits a matching enemy.

    // Check for Knight attacks
    for (const [dr, dc] of KNIGHT_MOVES) {
        const nr = r + dr, nc = c + dc;
        if (isValidPos(nr, nc)) {
            const piece = board[nr][nc];
            if (piece && piece[0] === attackerColor[0] && piece[1] === 'N') return true;
        }
    }

    // Check for Pawn attacks (Pawn captures are diagonal)
    // If we are 'w', attacker is 'b'. Black pawns attack "down" (row + 1).
    // So if we look "up" (row - 1), we might find a black pawn.
    const pawnDirection = attackerColor === 'white' ? 1 : -1; // Attacker's forward
    // But we are looking OUT from the target. 
    // If attacker is White (moves -1), they attack (r-1, c±1). 
    // So check (r+1, c±1) for White Pawn if we are the target.
    // No. White pawns move Row--. So they capture at (Row-1).
    // So if I am at (r,c), a White pawn at (r+1, c±1) could capture me.
    const lookDir = attackerColor === 'white' ? 1 : -1;
    for (const [dr, dc] of [[lookDir, -1], [lookDir, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (isValidPos(nr, nc)) {
            const piece = board[nr][nc];
            if (piece && piece[0] === attackerColor[0] && piece[1] === 'P') return true;
        }
    }

    // Check for sliding attacks (Rook/Queen)
    const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of orthoDirs) {
        for (let i = 1; i < BOARD_SIZE; i++) {
            const nr = r + dr * i, nc = c + dc * i;
            if (!isValidPos(nr, nc)) break;
            const piece = board[nr][nc];
            if (piece) {
                if (piece[0] === attackerColor[0] && (piece[1] === 'R' || piece[1] === 'Q')) return true;
                break; // Blocked
            }
        }
    }

    // Check for sliding attacks (Bishop/Queen)
    const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of diagDirs) {
        for (let i = 1; i < BOARD_SIZE; i++) {
            const nr = r + dr * i, nc = c + dc * i;
            if (!isValidPos(nr, nc)) break;
            const piece = board[nr][nc];
            if (piece) {
                if (piece[0] === attackerColor[0] && (piece[1] === 'B' || piece[1] === 'Q')) return true;
                break; // Blocked
            }
        }
    }

    // King attack (one step)
    for (const [dr, dc] of KING_MOVES) {
        const nr = r + dr, nc = c + dc;
        if (isValidPos(nr, nc)) {
            const piece = board[nr][nc];
            if (piece && piece[0] === attackerColor[0] && piece[1] === 'K') return true;
        }
    }

    return false;
}

function getValidMoves(row, col) {
    const pseudoMoves = getPseudoValidMoves(row, col);
    const piece = boardState[row][col];
    if (!piece) return [];

    const color = piece[0] === 'w' ? 'white' : 'black';
    const opponent = color === 'white' ? 'black' : 'white';

    return pseudoMoves.filter(move => {
        // Simulate move
        const tempBoard = boardState.map(r => [...r]);

        // Handle basic move simulation
        tempBoard[move.row][move.col] = piece;
        tempBoard[row][col] = null;

        // Note: For castling move, the King checks are already handled in generation essentially, 
        // but we double check the final position here.
        // For En Passant, we should simulate the capture of the pawn.
        if (move.isEnPassant) {
            // Remove the captured pawn
            const captureRow = row; // The pawn being captured is on the same row as start
            const captureCol = move.col;
            tempBoard[captureRow][captureCol] = null;
        }

        const kingPos = findKing(color, tempBoard);
        if (!kingPos) return false;

        return !isSquareUnderAttack(kingPos.row, kingPos.col, opponent, tempBoard);
    });
}

function getPieceSymbol(code) {
    if (!code) return '';
    const color = code[0] === 'w' ? 'white' : 'black';
    const type = code[1];

    switch (type) {
        case 'K': return PIECES[color].king;
        case 'Q': return PIECES[color].queen;
        case 'R': return PIECES[color].rook;
        case 'B': return PIECES[color].bishop;
        case 'N': return PIECES[color].knight;
        case 'P': return PIECES[color].pawn;
        default: return '';
    }
}

function handleSquareClick(e) {
    const square = e.target.closest('.square');
    if (!square) return;

    const row = parseInt(square.dataset.row);
    const col = parseInt(square.dataset.col);

    // Move Logic
    if (selectedSquare) {
        // Check if clicked square is a valid move
        const validMoves = getValidMoves(selectedSquare.row, selectedSquare.col);
        const isMove = validMoves.some(m => m.row === row && m.col === col);

        if (isMove) {
            // Execute move
            executeMove(selectedSquare, { row, col });
            selectedSquare = null;
            renderBoard();
            return;
        } else {
            // If clicked on another friendly piece, switch selection
            const piece = boardState[row][col];
            if (piece && piece.startsWith(currentPlayer === 'white' ? 'w' : 'b')) {
                selectedSquare = { row, col };
                renderBoard();
                return;
            }

            // Otherwise deselect
            selectedSquare = null;
            renderBoard();
            return;
        }
    }

    // Select Logic
    const piece = boardState[row][col];
    if (piece && piece.startsWith(currentPlayer === 'white' ? 'w' : 'b')) {
        selectedSquare = { row, col };
        renderBoard();
    }
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function getAlgebraicRef(row, col) {
    return FILES[col] + (8 - row);
}

function logMove(from, to, piece, captured, isCastling, isEnPassant, isCheck, isMate) {
    const historyElement = document.getElementById('move-history');
    const moveCount = historyElement.children.length; // Approximate

    let notation = '';

    if (isCastling) {
        notation = isCastling === 'king' ? 'O-O' : 'O-O-O';
    } else {
        const type = piece[1];
        if (type !== 'P') notation += type;

        // Disambiguation could go here

        if (captured || isEnPassant) notation += (type === 'P' ? FILES[from.col] : '') + 'x';

        notation += getAlgebraicRef(to.row, to.col);

        // Promotion
        if (type === 'P' && (to.row === 0 || to.row === 7)) {
            notation += '=Q';
        }
    }

    if (isMate) notation += '#';
    else if (isCheck) notation += '+';

    const moveItem = document.createElement('div');
    if (piece[0] === 'w') {
        const turnNum = Math.floor(moveCount / 2) + 1;
        moveItem.textContent = `${turnNum}. ${notation}`;
        moveItem.style.display = 'inline-block';
        moveItem.style.width = '50%';
    } else {
        moveItem.textContent = notation;
        moveItem.style.display = 'inline-block';
        moveItem.style.width = '50%';
        moveItem.style.textAlign = 'right';
    }
    historyElement.appendChild(moveItem);
    historyElement.scrollTop = historyElement.scrollHeight;
}

function updateCapturedUI(capturedPiece) {
    if (!capturedPiece) return;
    const color = capturedPiece[0] === 'w' ? 'white' : 'black'; // The captured piece color
    // If white captures black pawn, capturedPiece is 'bP'. It goes to White's collection?
    // Usually UI shows what each player HAS captured.
    // So 'captured-white' container shows BLACK pieces captured by White.

    const containerId = color === 'b' ? 'captured-white' : 'captured-black';
    const container = document.getElementById(containerId);

    const span = document.createElement('span');
    span.textContent = getPieceSymbol(capturedPiece);
    span.style.fontSize = '1.5rem';
    span.style.marginRight = '5px';
    container.appendChild(span);
}

function executeMove(from, to) {
    const validMoves = getPseudoValidMoves(from.row, from.col);
    const move = validMoves.find(m => m.row === to.row && m.col === to.col);
    if (!move) return;

    const piece = boardState[from.row][from.col];
    const color = piece[0] === 'w' ? 'white' : 'black';
    const type = piece[1];
    const opponent = color === 'w' ? 'black' : 'white'; // Corrected local opponent var

    // Handle Capture logic for Castling Rights (Rook captured)
    const targetPiece = boardState[to.row][to.col];
    let captured = targetPiece;

    if (targetPiece && targetPiece[1] === 'R') {
        const targetColor = targetPiece[0] === 'w' ? 'white' : 'black';
        if (to.col === 0) castlingRights[targetColor].queenSide = false;
        if (to.col === 7) castlingRights[targetColor].kingSide = false;
    }

    // En Passant Capture determination
    if (move.isEnPassant) {
        captured = boardState[from.row][to.col]; // The actual pawn being captured
    }

    // Update Board
    boardState[to.row][to.col] = piece;
    boardState[from.row][from.col] = null;

    // Handle Special Moves
    // 1. Castling
    if (move.isCastling) {
        if (move.isCastling === 'king') {
            const rook = boardState[from.row][7];
            boardState[from.row][5] = rook;
            boardState[from.row][7] = null;
        } else if (move.isCastling === 'queen') {
            const rook = boardState[from.row][0];
            boardState[from.row][3] = rook;
            boardState[from.row][0] = null;
        }
    }

    // 2. En Passant
    if (move.isEnPassant) {
        boardState[from.row][to.col] = null;
    }

    // 3. Promotion
    if (type === 'P') {
        if ((color === 'white' && to.row === 0) || (color === 'black' && to.row === 7)) {
            boardState[to.row][to.col] = color[0] + 'Q';
        }
    }

    // Update State: Castling Rights (Moving King/Rook)
    if (type === 'K') {
        castlingRights[color].kingSide = false;
        castlingRights[color].queenSide = false;
    }
    if (type === 'R') {
        if (from.col === 0) castlingRights[color].queenSide = false;
        if (from.col === 7) castlingRights[color].kingSide = false;
    }

    // Update State: En Passant Target
    enPassantTarget = null;
    if (type === 'P' && Math.abs(to.row - from.row) === 2) {
        enPassantTarget = {
            row: (from.row + to.row) / 2,
            col: from.col
        };
    }

    // Update lastMove state for highlighting
    lastMove = { from: from, to: to };

    // Switch turn
    currentPlayer = color === 'white' ? 'black' : 'white';
    updateStatus();
    renderBoard();

    // Check Game Over / Check Status
    let isCheck = false;
    let isMate = false;

    // We check the NEW current player (opponent of mover)
    const validMovesOpponent = getAllValidMoves(currentPlayer);
    const kingPos = findKing(currentPlayer, boardState);
    // Note: finding king of 'currentPlayer' (who just received the move)
    const inCheck = isSquareUnderAttack(kingPos.row, kingPos.col, color, boardState); // Attacker is 'color' (mover)

    if (inCheck) {
        isCheck = true;
        statusElement.textContent += " (Check)";
    }

    if (validMovesOpponent.length === 0) {
        if (inCheck) {
            isMate = true;
            statusElement.textContent = `Checkmate! ${color.charAt(0).toUpperCase() + color.slice(1)} wins!`;
        } else {
            statusElement.textContent = "Stalemate! Game Draw.";
        }
        boardElement.style.pointerEvents = 'none';
    }

    // Log Move and Update UI
    logMove(from, to, piece, captured, move.isCastling, move.isEnPassant, isCheck, isMate);
    updateCapturedUI(captured);
}

function getAllValidMoves(color) {
    const moves = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            const piece = boardState[r][c];
            if (piece && piece[0] === (color === 'white' ? 'w' : 'b')) {
                const pieceMoves = getValidMoves(r, c);
                moves.push(...pieceMoves);
            }
        }
    }
    return moves;
}

function checkGameOver(color) {
    const validMoves = getAllValidMoves(color);
    if (validMoves.length === 0) {
        // No moves - Checkmate or Stalemate
        const kingPos = findKing(color, boardState);
        const opponent = color === 'white' ? 'black' : 'white';
        if (isSquareUnderAttack(kingPos.row, kingPos.col, opponent, boardState)) {
            statusElement.textContent = `Checkmate! ${opponent.charAt(0).toUpperCase() + opponent.slice(1)} wins!`;
        } else {
            statusElement.textContent = "Stalemate! Game Draw.";
        }
        // Disable board interaction
        boardElement.style.pointerEvents = 'none';
        return true;
    }

    // Check Status update for Check
    const kingPos = findKing(color, boardState);
    const opponent = color === 'white' ? 'black' : 'white';
    if (isSquareUnderAttack(kingPos.row, kingPos.col, opponent, boardState)) {
        statusElement.textContent += " (Check)";
    }

    return false;
}

function renderBoard() {
    const squares = document.querySelectorAll('.square');

    // Calculate valid moves only if something is selected
    let validMoves = [];
    if (selectedSquare) {
        validMoves = getValidMoves(selectedSquare.row, selectedSquare.col);
    }

    squares.forEach(square => {
        const row = parseInt(square.dataset.row);
        const col = parseInt(square.dataset.col);
        const pieceCode = boardState[row][col];

        square.className = 'square ' + ((row + col) % 2 === 0 ? 'light' : 'dark');
        square.textContent = '';

        if (pieceCode) {
            const pieceSpan = document.createElement('span');
            pieceSpan.className = 'piece';
            pieceSpan.textContent = getPieceSymbol(pieceCode);
            pieceSpan.style.color = pieceCode[0] === 'w' ? '#fff' : '#000';
            square.appendChild(pieceSpan);
        }

        // Highlight selection
        if (selectedSquare && selectedSquare.row === row && selectedSquare.col === col) {
            square.classList.add('selected');
        }

        // Highlight last move
        if (lastMove) {
            if ((lastMove.from.row === row && lastMove.from.col === col) ||
                (lastMove.to.row === row && lastMove.to.col === col)) {
                square.classList.add('last-move');
            }
        }

        // Highlight moves
        const isTarget = validMoves.some(m => m.row === row && m.col === col);
        if (isTarget) {
            if (pieceCode) {
                square.classList.add('highlight-capture');
            } else {
                square.classList.add('highlight');
            }
        }
    });
}

function updateStatus() {
    statusElement.textContent = currentPlayer === 'white' ? "White's Turn" : "Black's Turn";
}

function resetGame() {
    setupInitialPosition();
    boardElement.style.pointerEvents = 'auto'; // Re-enable interaction
    document.getElementById('move-history').innerHTML = '';
    document.getElementById('captured-white').innerHTML = '';
    document.getElementById('captured-black').innerHTML = '';
    renderBoard();
    updateStatus();
}

// Start
initGame();
