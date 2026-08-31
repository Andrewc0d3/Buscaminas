import { useState, useEffect, useRef, useCallback } from "react";
import "./App.css";

// Dificultades preconfiguradas
const DIFFICULTIES = {
  facil: { name: "Fácil", rows: 8, cols: 8, mines: 10, cellSize: 42 },
  medio: { name: "Medio", rows: 10, cols: 10, mines: 15, cellSize: 38 },
  dificil: { name: "Difícil", rows: 12, cols: 12, mines: 24, cellSize: 32 }
};

// Generador de sonidos con Web Audio API (sin dependencias externas)
class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  playClick() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.05);
  }

  playFlag() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, this.ctx.currentTime);
    osc.frequency.setValueAtTime(520, this.ctx.currentTime + 0.04);
    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  playExplosion() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    // Ruido para simular detonación
    const bufferSize = this.ctx.sampleRate * 0.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(300, this.ctx.currentTime);
    filter.frequency.linearRampToValueAtTime(50, this.ctx.currentTime + 0.4);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  playWin() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + i * 0.1);
      gain.gain.setValueAtTime(0, this.ctx.currentTime + i * 0.1);
      gain.gain.linearRampToValueAtTime(0.2, this.ctx.currentTime + i * 0.1 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + i * 0.1 + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + i * 0.1);
      osc.stop(this.ctx.currentTime + i * 0.1 + 0.3);
    });
  }
}

const sounds = new SoundManager();

export default function App() {
  const [difficultyKey, setDifficultyKey] = useState("medio");
  const config = DIFFICULTIES[difficultyKey];

  const [board, setBoard] = useState([]);
  const [gameStatus, setGameStatus] = useState("idle"); // idle, playing, won, lost
  const [timer, setTimer] = useState(0);
  const [flagCount, setFlagCount] = useState(0);
  const [flagMode, setFlagMode] = useState(false); // Modo bandera para móviles
  const [isMuted, setIsMuted] = useState(false);
  const [explodedCell, setExplodedCell] = useState(null);
  const [isFacePressed, setIsFacePressed] = useState(false);
  const [bestTimes, setBestTimes] = useState(() => {
    try {
      const saved = localStorage.getItem("buscaminas_best_times");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const timerRef = useRef(null);
  const touchTimerRef = useRef(null);

  // Inicializar tablero vacío
  const initEmptyBoard = useCallback((rows, cols) => {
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
    return newBoard;
  }, []);

  // Iniciar o reiniciar partida
  const resetGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setBoard(initEmptyBoard(config.rows, config.cols));
    setGameStatus("idle");
    setTimer(0);
    setFlagCount(0);
    setExplodedCell(null);
  }, [config, initEmptyBoard]);

  // Al cambiar dificultad o cargar
  useEffect(() => {
    resetGame();
  }, [difficultyKey, resetGame]);

  // Control del temporizador
  useEffect(() => {
    if (gameStatus === "playing") {
      timerRef.current = setInterval(() => {
        setTimer((t) => Math.min(t + 1, 999));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [gameStatus]);

  // Poblar minas asegurando primer clic seguro
  const populateMines = (initialBoard, firstR, firstC) => {
    let newBoard = initialBoard.map((row) => row.map((cell) => ({ ...cell })));
    let placed = 0;
    const { rows, cols, mines } = config;

    while (placed < mines) {
      const r = Math.floor(Math.random() * rows);
      const c = Math.floor(Math.random() * cols);

      // Evitar colocar mina en la celda del primer clic o en sus adyacentes
      const isAroundFirstClick = Math.abs(r - firstR) <= 1 && Math.abs(c - firstC) <= 1;

      if (!newBoard[r][c].mine && !isAroundFirstClick) {
        newBoard[r][c].mine = true;
        placed++;
      }
    }

    // Si no se pudieron ubicar todas las minas respetando el radio, colocar donde esté libre
    if (placed < mines) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (placed >= mines) break;
          if (!newBoard[r][c].mine && !(r === firstR && c === firstC)) {
            newBoard[r][c].mine = true;
            placed++;
          }
        }
      }
    }

    // Calcular minas vecinas
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!newBoard[r][c].mine) {
          let count = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && newBoard[nr][nc].mine) {
                count++;
              }
            }
          }
          newBoard[r][c].neighborMines = count;
        }
      }
    }

    return newBoard;
  };

  // Revelar celda
  const revealCell = (r, c) => {
    if (gameStatus === "won" || gameStatus === "lost") return;
    if (board[r][c].revealed || board[r][c].flagged) return;

    let currentBoard = board;

    // Primer clic: generar minas garantizando celda libre
    if (gameStatus === "idle") {
      currentBoard = populateMines(board, r, c);
      setGameStatus("playing");
    }

    let nextBoard = currentBoard.map((row) => row.map((cell) => ({ ...cell })));

    // Si pisó una mina: Fin del juego
    if (nextBoard[r][c].mine) {
      setExplodedCell({ r, c });
      setGameStatus("lost");
      sounds.playExplosion();

      // Revelar todas las minas
      nextBoard.forEach((row, ri) =>
        row.forEach((cell, ci) => {
          if (cell.mine) {
            cell.revealed = true;
          }
          // Si tenía bandera incorrecta
          if (cell.flagged && !cell.mine) {
            cell.flaggedWrong = true;
          }
        })
      );
      setBoard(nextBoard);
      return;
    }

    // Revelado recursivo (flood fill)
    sounds.playClick();
    const queue = [[r, c]];
    nextBoard[r][c].revealed = true;

    while (queue.length > 0) {
      const [currR, currC] = queue.shift();

      if (nextBoard[currR][currC].neighborMines === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = currR + dr;
            const nc = currC + dc;

            if (
              nr >= 0 &&
              nr < config.rows &&
              nc >= 0 &&
              nc < config.cols &&
              !nextBoard[nr][nc].revealed &&
              !nextBoard[nr][nc].flagged &&
              !nextBoard[nr][nc].mine
            ) {
              nextBoard[nr][nc].revealed = true;
              if (nextBoard[nr][nc].neighborMines === 0) {
                queue.push([nr, nc]);
              }
            }
          }
        }
      }
    }

    setBoard(nextBoard);
    checkVictory(nextBoard);
  };

  // Poner o quitar bandera
  const toggleFlag = (e, r, c) => {
    if (e && e.preventDefault) e.preventDefault();
    if (gameStatus === "won" || gameStatus === "lost") return;
    if (board[r][c].revealed) return;

    sounds.playFlag();
    let nextBoard = board.map((row) => row.map((cell) => ({ ...cell })));
    const willBeFlagged = !nextBoard[r][c].flagged;
    nextBoard[r][c].flagged = willBeFlagged;

    setBoard(nextBoard);
    setFlagCount((prev) => (willBeFlagged ? prev + 1 : prev - 1));

    // Si aún está en idle y se pone bandera, iniciar el timer
    if (gameStatus === "idle") {
      setGameStatus("playing");
    }
  };

  // Manejo de clic según modo (Descubrir o Bandera)
  const handleCellClick = (r, c) => {
    if (flagMode) {
      toggleFlag(null, r, c);
    } else {
      revealCell(r, c);
    }
  };

  // Soporte para pulsación larga en móvil
  const handleTouchStart = (r, c) => {
    touchTimerRef.current = setTimeout(() => {
      toggleFlag(null, r, c);
    }, 380);
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
    }
  };

  // Comprobar si el jugador ha ganado
  const checkVictory = (b) => {
    const totalSafe = config.rows * config.cols - config.mines;
    let revealedCount = 0;

    b.forEach((row) => {
      row.forEach((cell) => {
        if (cell.revealed && !cell.mine) {
          revealedCount++;
        }
      });
    });

    if (revealedCount === totalSafe) {
      setGameStatus("won");
      sounds.playWin();

      // Guardar récord
      const currentBest = bestTimes[difficultyKey];
      if (!currentBest || timer < currentBest) {
        const updated = { ...bestTimes, [difficultyKey]: timer };
        setBestTimes(updated);
        try {
          localStorage.setItem("buscaminas_best_times", JSON.stringify(updated));
        } catch (err) {
          console.error(err);
        }
      }
    }
  };

  const toggleSound = () => {
    sounds.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  // Emoji dinámico de la carita
  const getFaceEmoji = () => {
    if (gameStatus === "lost") return "😵";
    if (gameStatus === "won") return "😎";
    if (isFacePressed) return "😮";
    return "🟢";
  };

  const minesRemaining = Math.max(0, config.mines - flagCount);

  return (
    <div className="game-wrapper">
      <div className="game-container">
        <div className="container-glow-top" />

        {/* Encabezado */}
        <header className="header-section">
          <div className="app-badge">
            <span className="pulse-dot" />
            Edición Esmeralda
          </div>
          <h1 className="game-title">BUSCAMINAS</h1>
        </header>

        {/* Selector de dificultad */}
        <div className="difficulty-selector" role="group" aria-label="Seleccionar dificultad">
          {Object.entries(DIFFICULTIES).map(([key, item]) => (
            <button
              key={key}
              className={`diff-btn ${difficultyKey === key ? "active" : ""}`}
              onClick={() => setDifficultyKey(key)}
            >
              <span>{item.name}</span>
              <span className="diff-size">
                {item.rows}x{item.cols} • {item.mines} 💣
              </span>
            </button>
          ))}
        </div>

        {/* Tablero HUD de mando */}
        <div className="hud-bar">
          {/* Contador de minas restantes */}
          <div className="hud-counter" title="Minas restantes">
            <span className="hud-icon">💣</span>
            <div className="led-display">
              {String(minesRemaining).padStart(2, "0")}
            </div>
          </div>

          {/* Botón central de reinicio con carita reactiva */}
          <button
            className="face-btn"
            onClick={resetGame}
            title="Reiniciar juego"
            aria-label="Reiniciar juego"
          >
            {getFaceEmoji()}
          </button>

          {/* Cronómetro */}
          <div className="hud-counter" title="Tiempo transcurrido">
            <span className="hud-icon">⏱️</span>
            <div className="led-display">
              {String(timer).padStart(3, "0")}
            </div>
          </div>
        </div>

        {/* Tablero de juego */}
        <main className="board-container">
          <div
            className="board-grid"
            style={{
              gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
              width: `min(92vw, ${config.cols * config.cellSize}px)`
            }}
            onMouseDown={() => setIsFacePressed(true)}
            onMouseUp={() => setIsFacePressed(false)}
            onMouseLeave={() => setIsFacePressed(false)}
          >
            {board.map((row, r) =>
              row.map((cell, c) => {
                const isExploded = explodedCell && explodedCell.r === r && explodedCell.c === c;

                let cellClass = "cell ";
                let content = "";

                if (cell.revealed) {
                  cellClass += "cell-revealed ";
                  if (cell.mine) {
                    cellClass += isExploded ? "cell-exploded " : "cell-mine ";
                    content = "💣";
                  } else if (cell.neighborMines > 0) {
                    cellClass += `num-${cell.neighborMines} `;
                    content = cell.neighborMines;
                  }
                } else {
                  cellClass += "cell-unrevealed ";
                  if (cell.flagged) {
                    cellClass += "cell-flagged ";
                    content = <span className="flag-icon">🚩</span>;
                  }
                }

                return (
                  <button
                    key={`${r}-${c}`}
                    className={cellClass}
                    style={{
                      aspectRatio: "1/1",
                      height: "auto"
                    }}
                    onClick={() => handleCellClick(r, c)}
                    onContextMenu={(e) => toggleFlag(e, r, c)}
                    onTouchStart={() => handleTouchStart(r, c)}
                    onTouchEnd={handleTouchEnd}
                    aria-label={`Fila ${r + 1}, Columna ${c + 1}`}
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </main>

        {/* Barra de herramientas / Modos */}
        <div className="toolbar-section">
          <button
            className={`tool-btn ${flagMode ? "mode-active" : ""}`}
            onClick={() => setFlagMode(!flagMode)}
            title="Cambiar modo de toque para móvil"
          >
            {flagMode ? "🚩 Modo Bandera" : "👆 Modo Descubrir"}
          </button>

          <button
            className="tool-btn"
            onClick={toggleSound}
            title={isMuted ? "Activar sonido" : "Silenciar"}
          >
            {isMuted ? "🔇 Silenciado" : "🔊 Sonido"}
          </button>
        </div>

        {/* Banners de fin de partida */}
        {gameStatus === "won" && (
          <div className="status-banner banner-win">
            <div className="banner-text-group">
              <span className="banner-title">🏆 ¡Victoria Esmeralda!</span>
              <span className="banner-subtitle">
                Completado en {timer}s
                {bestTimes[difficultyKey] && ` • Mejor récord: ${bestTimes[difficultyKey]}s`}
              </span>
            </div>
            <button className="banner-btn" onClick={resetGame}>
              Jugar de nuevo
            </button>
          </div>
        )}

        {gameStatus === "lost" && (
          <div className="status-banner banner-lose">
            <div className="banner-text-group">
              <span className="banner-title">💥 ¡Detonación!</span>
              <span className="banner-subtitle">Has tocado una mina. ¡Inténtalo de nuevo!</span>
            </div>
            <button className="banner-btn" onClick={resetGame}>
              Reintentar
            </button>
          </div>
        )}
      </div>

      {/* Pie con sugerencias */}
      <footer className="game-footer">
        <div className="footer-tip">
          <span>🖱️</span> Clic izquierdo para cavar
        </div>
        <div className="footer-tip">
          <span>🚩</span> Clic derecho / Mantener para marcar
        </div>
      </footer>
    </div>
  );
}