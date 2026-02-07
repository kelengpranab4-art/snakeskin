(function () {
  "use strict";

  var canvas = document.getElementById("board");
  var ctx = canvas.getContext("2d");
  var scoreEl = document.getElementById("score");
  var statusEl = document.getElementById("status");
  var overlay = document.getElementById("overlay");
  var overlayText = document.getElementById("overlayText");
  var pauseBtn = document.getElementById("pauseBtn");
  var restartBtn = document.getElementById("restartBtn");
  var soundBtn = document.getElementById("soundBtn");
  var touchControls = document.getElementById("touchControls");

  var gridSize = 20;
  var cellSize = Math.floor(canvas.width / gridSize);
  var tickMs = 120;

  var state = SnakeLogic.createInitialState({ gridSize: gridSize, seed: Date.now() & 0xffffffff });
  var soundEnabled = true;
  var audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) {
        audioCtx = new Ctor();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type) {
    if (!soundEnabled) {
      return;
    }
    ensureAudioContext();
    if (!audioCtx) {
      return;
    }
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  function playEat() {
    playTone(640, 0.08, "square");
  }

  function playPause() {
    playTone(320, 0.08, "triangle");
  }

  function playGameOver() {
    playTone(180, 0.18, "sawtooth");
    setTimeout(function () {
      playTone(120, 0.22, "sawtooth");
    }, 120);
  }

  function resizeCanvas() {
    var maxSize = Math.min(480, Math.floor(window.innerWidth - 48));
    var size = Math.max(320, Math.min(maxSize, 480));
    cellSize = Math.floor(size / gridSize);
    var boardSize = cellSize * gridSize;
    canvas.width = boardSize;
    canvas.height = boardSize;
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    if (state.over) {
      statusEl.textContent = state.won ? "You filled the grid." : "Game over.";
    } else if (state.paused) {
      statusEl.textContent = "Paused.";
    } else {
      statusEl.textContent = "";
    }

    if (state.over || state.paused) {
      overlay.hidden = false;
      overlayText.textContent = state.over
        ? (state.won ? "You win! Press R to restart." : "Game over. Press R to restart.")
        : "Paused. Press Space to resume.";
    } else {
      overlay.hidden = true;
    }

    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    soundBtn.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
    soundBtn.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (var i = 0; i <= gridSize; i += 1) {
      var p = i * cellSize + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, gridSize * cellSize);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(gridSize * cellSize, p);
      ctx.stroke();
    }
  }

  function roundRectPath(x, y, w, h, r) {
    var radius = Math.max(2, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawFood(point) {
    var x = point.x * cellSize + cellSize / 2;
    var y = point.y * cellSize + cellSize / 2;
    var r = cellSize * 0.32;
    ctx.fillStyle = "#cf3c3c";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSnakeSegment(point, index, total) {
    var x = point.x * cellSize + 1;
    var y = point.y * cellSize + 1;
    var size = cellSize - 2;
    var t = total <= 1 ? 0 : index / (total - 1);
    var light = 55 - t * 14;
    var base = "hsl(140, 45%, " + light + "%)";
    var highlight = "hsl(140, 55%, " + (light + 8) + "%)";
    var radius = size * 0.3;
    var grad = ctx.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, highlight);
    grad.addColorStop(1, base);

    ctx.fillStyle = grad;
    roundRectPath(x, y, size, size, radius);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    roundRectPath(x + size * 0.15, y + size * 0.15, size * 0.35, size * 0.22, radius * 0.6);
    ctx.fill();
  }

  function drawEyes(head, dir) {
    var centerX = head.x * cellSize + cellSize / 2;
    var centerY = head.y * cellSize + cellSize / 2;
    var forward = cellSize * 0.2;
    var side = cellSize * 0.18;
    var dx = dir.x * forward;
    var dy = dir.y * forward;
    var perpX = -dir.y * side;
    var perpY = dir.x * side;
    var eyeRadius = Math.max(2, cellSize * 0.08);
    var eye1x = centerX + dx + perpX;
    var eye1y = centerY + dy + perpY;
    var eye2x = centerX + dx - perpX;
    var eye2y = centerY + dy - perpY;

    ctx.fillStyle = "#0d0d0d";
    ctx.beginPath();
    ctx.arc(eye1x, eye1y, eyeRadius, 0, Math.PI * 2);
    ctx.arc(eye2x, eye2y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    ctx.beginPath();
    ctx.arc(eye1x - eyeRadius * 0.3, eye1y - eyeRadius * 0.3, eyeRadius * 0.35, 0, Math.PI * 2);
    ctx.arc(eye2x - eyeRadius * 0.3, eye2y - eyeRadius * 0.3, eyeRadius * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
    ctx.fillStyle = "#121212";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawGrid();

    if (state.food) {
      drawFood(state.food);
    }

    for (var i = state.snake.length - 1; i >= 0; i -= 1) {
      drawSnakeSegment(state.snake[i], i, state.snake.length);
    }

    drawEyes(state.snake[0], state.dir);

    updateHud();
  }

  function restart() {
    state = SnakeLogic.createInitialState({ gridSize: gridSize, seed: Date.now() & 0xffffffff });
    render();
  }

  function handleDirection(dir) {
    state = SnakeLogic.setDirection(state, dir);
  }

  function handleKeydown(event) {
    ensureAudioContext();
    var key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "r"].indexOf(key) !== -1) {
      event.preventDefault();
    }

    if (key === "arrowup" || key === "w") {
      handleDirection({ x: 0, y: -1 });
    } else if (key === "arrowdown" || key === "s") {
      handleDirection({ x: 0, y: 1 });
    } else if (key === "arrowleft" || key === "a") {
      handleDirection({ x: -1, y: 0 });
    } else if (key === "arrowright" || key === "d") {
      handleDirection({ x: 1, y: 0 });
    } else if (key === " ") {
      state = SnakeLogic.togglePause(state);
      playPause();
    } else if (key === "r") {
      restart();
    }

    render();
  }

  function handleControlClick(event) {
    ensureAudioContext();
    var button = event.target.closest("button[data-dir]");
    if (!button) {
      return;
    }
    var dir = button.getAttribute("data-dir");
    if (dir === "up") {
      handleDirection({ x: 0, y: -1 });
    } else if (dir === "down") {
      handleDirection({ x: 0, y: 1 });
    } else if (dir === "left") {
      handleDirection({ x: -1, y: 0 });
    } else if (dir === "right") {
      handleDirection({ x: 1, y: 0 });
    }
    render();
  }

  function tick() {
    var prev = state;
    state = SnakeLogic.step(state);
    if (!prev.over && state.over) {
      playGameOver();
    } else if (state.score > prev.score) {
      playEat();
    }
    render();
  }

  resizeCanvas();
  window.addEventListener("resize", function () {
    resizeCanvas();
    render();
  });
  document.addEventListener("keydown", handleKeydown);
  touchControls.addEventListener("click", handleControlClick);
  pauseBtn.addEventListener("click", function () {
    state = SnakeLogic.togglePause(state);
    playPause();
    render();
  });
  restartBtn.addEventListener("click", restart);
  soundBtn.addEventListener("click", function () {
    ensureAudioContext();
    soundEnabled = !soundEnabled;
    render();
  });

  render();
  setInterval(tick, tickMs);
})();
