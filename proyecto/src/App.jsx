import { useState, useEffect } from "react";

/*
CONFIGURACIÓN DEL JUEGO
rows = filas
cols = columnas
mines = cantidad de minas
*/
const rows = 10;
const cols = 10;
const mines = 15;

function App() {

  // estado del tablero
  const [board, setBoard] = useState([]);

  // estado del juego
  const [gameOver, setGameOver] = useState(false);
  const [win, setWin] = useState(false);

  /*
  FUNCION PARA CREAR TABLERO VACIO
  */
  function createBoard() {

    // crear matriz vacía
    let newBoard = [];

    for (let r = 0; r < rows; r++) {

      let row = [];

      for (let c = 0; c < cols; c++) {

        row.push({
          mine: false,
          revealed: false,
          flagged: false,
          neighborMines: 0
        });

      }

      newBoard.push(row);

    }

    // colocar minas aleatoriamente
    let minesPlaced = 0;

    while (minesPlaced < mines) {

      let r = Math.floor(Math.random() * rows);
      let c = Math.floor(Math.random() * cols);

      if (!newBoard[r][c].mine) {

        newBoard[r][c].mine = true;
        minesPlaced++;

      }

    }

    // calcular minas cercanas
    for (let r = 0; r < rows; r++) {

      for (let c = 0; c < cols; c++) {

        if (!newBoard[r][c].mine) {

          let count = 0;

          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {

              let nr = r + dr;
              let nc = c + dc;

              if (
                nr >= 0 &&
                nr < rows &&
                nc >= 0 &&
                nc < cols &&
                newBoard[nr][nc].mine
              ) {
                count++;
              }

            }
          }

          newBoard[r][c].neighborMines = count;

        }

      }

    }

    return newBoard;
  }

  /*
  INICIALIZAR TABLERO
  */
  useEffect(() => {
    setBoard(createBoard());
  }, []);

  /*
  REINICIAR PARTIDA
  */
  function resetGame() {

    setBoard(createBoard());
    setGameOver(false);
    setWin(false);

  }

  /*
  REVELAR CELDA
  */
  function revealCell(r, c) {

    if (gameOver || board[r][c].revealed || board[r][c].flagged) return;

    let newBoard = [...board];

    newBoard[r][c].revealed = true;

    if (newBoard[r][c].mine) {

      setGameOver(true);

      // mostrar todas las minas
      newBoard.forEach(row =>
        row.forEach(cell => {
          if (cell.mine) cell.revealed = true;
        })
      );

      setBoard(newBoard);
      return;
    }

    // si no tiene minas cercanas abrir celdas vecinas
    if (newBoard[r][c].neighborMines === 0) {

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {

          let nr = r + dr;
          let nc = c + dc;

          if (
            nr >= 0 &&
            nr < rows &&
            nc >= 0 &&
            nc < cols &&
            !newBoard[nr][nc].revealed
          ) {
            revealCell(nr, nc);
          }

        }
      }

    }

    setBoard([...newBoard]);
    checkWin(newBoard);

  }

  /*
  COLOCAR BANDERA
  */
  function toggleFlag(e, r, c) {

    e.preventDefault();

    if (gameOver || board[r][c].revealed) return;

    let newBoard = [...board];

    newBoard[r][c].flagged = !newBoard[r][c].flagged;

    setBoard(newBoard);

  }

  /*
  VERIFICAR VICTORIA
  */
  function checkWin(b) {

    let safeCells = rows * cols - mines;
    let revealed = 0;

    b.forEach(row =>
      row.forEach(cell => {
        if (cell.revealed && !cell.mine) revealed++;
      })
    );

    if (revealed === safeCells) {

      setWin(true);
      setGameOver(true);

    }

  }

  /*
  RENDER
  */
  return (

    <div style={{ textAlign: "center", fontFamily: "sans-serif" }}>

      <h1>Buscaminas 💣</h1>

      <button onClick={resetGame}>Reiniciar</button>

      {gameOver && !win && <h2>💥 Perdiste</h2>}
      {win && <h2>🏆 Ganaste</h2>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 40px)`,
          justifyContent: "center",
          marginTop: "20px"
        }}
      >

        {board.map((row, r) =>
          row.map((cell, c) => {

            let content = "";

            if (cell.revealed) {

              if (cell.mine) content = "💣";
              else if (cell.neighborMines > 0) content = cell.neighborMines;

            } else if (cell.flagged) {
              content = "🚩";
            }

            return (

              <div
                key={`${r}-${c}`}
                onClick={() => revealCell(r, c)}
                onContextMenu={(e) => toggleFlag(e, r, c)}
                style={{
                  width: 40,
                  height: 40,
                  border: "1px solid black",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  background: cell.revealed
                    ? cell.mine
                      ? "#e04848"
                      : "#54e919"
                    : "#999",
                  fontWeight: "bold"
                }}
              >

                {content}

              </div>

            );

          })
        )}

      </div>

    </div>

  );
}

export default App;