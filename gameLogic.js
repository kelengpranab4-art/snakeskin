(function () {
  "use strict";

  var DEFAULT_GRID = 20;

  function nextSeed(seed) {
    return ((seed * 1664525 + 1013904223) >>> 0);
  }

  function randInt(seed, max) {
    var next = nextSeed(seed);
    return { value: next % max, seed: next };
  }

  function pointEquals(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function isOpposite(a, b) {
    return a.x === -b.x && a.y === -b.y;
  }

  function withinBounds(point, gridSize) {
    return point.x >= 0 && point.y >= 0 && point.x < gridSize && point.y < gridSize;
  }

  function pickFood(gridSize, snake, seed) {
    var empty = [];
    for (var y = 0; y < gridSize; y += 1) {
      for (var x = 0; x < gridSize; x += 1) {
        var occupied = false;
        for (var i = 0; i < snake.length; i += 1) {
          if (snake[i].x === x && snake[i].y === y) {
            occupied = true;
            break;
          }
        }
        if (!occupied) {
          empty.push({ x: x, y: y });
        }
      }
    }

    if (empty.length === 0) {
      return { food: null, seed: seed, full: true };
    }

    var pick = randInt(seed, empty.length);
    return { food: empty[pick.value], seed: pick.seed, full: false };
  }

  function createInitialState(options) {
    var gridSize = (options && options.gridSize) || DEFAULT_GRID;
    var seed;
    if (options && typeof options.seed === "number") {
      seed = (options.seed >>> 0);
    } else {
      seed = (Date.now() & 0xffffffff) >>> 0;
    }

    var mid = Math.floor(gridSize / 2);
    var snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid }
    ];

    var foodPick = pickFood(gridSize, snake, seed);

    return {
      gridSize: gridSize,
      snake: snake,
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: foodPick.food,
      score: 0,
      over: false,
      paused: false,
      won: false,
      seed: foodPick.seed
    };
  }

  function setDirection(state, dir) {
    if (state.over || state.paused) {
      return state;
    }
    if (isOpposite(dir, state.dir)) {
      return state;
    }
    return Object.assign({}, state, { nextDir: dir });
  }

  function togglePause(state) {
    if (state.over) {
      return state;
    }
    return Object.assign({}, state, { paused: !state.paused });
  }

  function step(state) {
    if (state.over || state.paused) {
      return state;
    }

    var dir = state.nextDir || state.dir;
    var head = state.snake[0];
    var newHead = { x: head.x + dir.x, y: head.y + dir.y };

    if (!withinBounds(newHead, state.gridSize)) {
      return Object.assign({}, state, { over: true });
    }

    var willGrow = state.food && pointEquals(newHead, state.food);
    var body = willGrow ? state.snake : state.snake.slice(0, -1);
    for (var i = 0; i < body.length; i += 1) {
      if (pointEquals(body[i], newHead)) {
        return Object.assign({}, state, { over: true });
      }
    }

    var newSnake = [newHead].concat(willGrow ? state.snake : state.snake.slice(0, -1));
    var score = state.score + (willGrow ? 1 : 0);
    var food = state.food;
    var seed = state.seed;
    var won = state.won;

    if (willGrow) {
      var pick = pickFood(state.gridSize, newSnake, seed);
      food = pick.food;
      seed = pick.seed;
      won = pick.full;
      if (won) {
        return Object.assign({}, state, {
          snake: newSnake,
          dir: dir,
          nextDir: dir,
          score: score,
          food: food,
          seed: seed,
          won: true,
          over: true
        });
      }
    }

    return Object.assign({}, state, {
      snake: newSnake,
      dir: dir,
      nextDir: dir,
      score: score,
      food: food,
      seed: seed,
      won: won
    });
  }

  window.SnakeLogic = {
    createInitialState: createInitialState,
    setDirection: setDirection,
    togglePause: togglePause,
    step: step
  };
})();
