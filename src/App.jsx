import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { algorithmIds, measureAlgorithm } from './algorithms/pathfinding.js';
import ActionPanel from './components/ActionPanel.jsx';
import Controls from './components/Controls.jsx';
import ComparePanel from './components/ComparePanel.jsx';
import GridBoard from './components/GridBoard.jsx';
import LanguageSwitch from './components/LanguageSwitch.jsx';
import Onboarding from './components/Onboarding.jsx';
import PathLabLogo from './components/PathLabLogo.jsx';
import StatsPanel from './components/StatsPanel.jsx';
import de from './i18n/de.json';
import en from './i18n/en.json';
import {
  playClickSound,
  playCompareSound,
  playGoalReachedSound,
  playNoPathSound,
  playRedoSound,
  playResetSound,
  playSimulationStartSound,
  playUndoSound
} from './utils/sound.js';
import { createRedoState, createUndoState, pushHistoryEntry } from './utils/history.js';
import { readPreferences, writePreferences } from './utils/preferences.js';
import { createPreset } from './utils/presets.js';
import {
  DEFAULT_START,
  DEFAULT_TARGET,
  applySearchType,
  cloneGridWithClearedSearch,
  countCells,
  createGrid,
  getTerrainCostTotal,
  isBlockedForSpecialTool,
  moveSpecialNode,
  setCellType
} from './utils/grid.js';

const dictionaries = { de, en };
const BASE_DELAY = 120;
const PRIVACY_URL = `${import.meta.env.BASE_URL}privacy.html`;
const emptyStats = { visited: 0, pathLength: 0, pathCost: 0, calculationMs: 0, animationMs: 0 };

function translate(template, values = {}) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, String(value)),
    template
  );
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRunMetrics(result) {
  return {
    visited: result.visitedOrder.length,
    pathLength: result.pathLength,
    pathCost: result.pathCost,
    calculationMs: result.calculationMs
  };
}

function createBoard(grid = createGrid(), startNode = DEFAULT_START, targetNode = DEFAULT_TARGET, preset = 'custom') {
  return { grid, startNode, targetNode, preset };
}

export default function App() {
  const [preferences, setPreferences] = useState(readPreferences);
  const { language, theme, speed } = preferences;
  const dictionary = dictionaries[language];
  useEffect(() => writePreferences(preferences), [preferences]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const [board, setBoard] = useState(createBoard);
  const { grid, startNode, targetNode, preset } = board;
  const [tool, setTool] = useState('wall');
  const [algorithm, setAlgorithm] = useState('bfs');
  const [isRunning, setIsRunning] = useState(false);
  const runVersion = useRef(0);
  useEffect(() => () => { runVersion.current += 1; }, []);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [status, setStatus] = useState({ key: 'initial' });
  const [stats, setStats] = useState(emptyStats);
  const [comparisonRows, setComparisonRows] = useState([]);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [explanationKey, setExplanationKey] = useState('ready');
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  const activeAlgorithm = { id: algorithm, ...dictionary.algorithms[algorithm] };
  const statusMessage = translate(dictionary.status[status.key], {
    algorithm: dictionary.algorithms[status.algorithm]?.name,
    count: status.count,
    preset: dictionary.presets[status.preset]
  });
  const hoveredCell = hoveredNode ? grid[hoveredNode.row][hoveredNode.col] : null;

  const wallCount = useMemo(() => countCells(grid, 'wall'), [grid]);
  const boardCost = useMemo(() => getTerrainCostTotal(grid), [grid]);

  const clearResults = useCallback(() => {
    setStats(emptyStats);
    setComparisonRows([]);
    setExplanationKey('ready');
  }, []);

  const pushHistory = () => {
    setUndoStack((current) => pushHistoryEntry(current, board));
    setRedoStack([]);
  };

  const restoreSnapshot = useCallback((snapshot) => {
    setBoard(snapshot);
    clearResults();
  }, [clearResults]);

  const switchLanguage = (nextLanguage) => {
    playClickSound();
    setPreferences((current) => ({ ...current, language: nextLanguage }));
  };

  const updateCell = (row, col, { commitHistory = true } = {}) => {
    if (isRunning) return false;
    const node = { row, col };
    const cell = grid[row][col];
    const isEndpointTool = tool === 'start' || tool === 'target';
    const endpoint = tool === 'start' ? 'startNode' : 'targetNode';
    const nextType = tool === 'erase' ? 'empty' : tool;
    if (isEndpointTool ? (isBlockedForSpecialTool(cell) || cell.type === 'wall')
      : (isBlockedForSpecialTool(cell) || (cell.previousType ?? cell.type) === nextType)) return false;

    playClickSound();
    if (commitHistory) pushHistory();
    setBoard((current) => {
      const cleanGrid = cloneGridWithClearedSearch(current.grid);
      if (isEndpointTool) {
        return { ...current, grid: moveSpecialNode(cleanGrid, current[endpoint], node, tool), [endpoint]: node, preset: 'custom' };
      }
      return { ...current, grid: setCellType(cleanGrid, node, nextType), preset: 'custom' };
    });
    clearResults();
    return true;
  };

  const undo = () => {
    if (!undoStack.length || isRunning) return;
    playUndoSound();
    const nextState = createUndoState(undoStack, redoStack, board);
    setUndoStack(nextState.undoStack);
    setRedoStack(nextState.redoStack);
    restoreSnapshot(nextState.snapshot);
    setStatus({ key: 'undo' });
  };

  const redo = () => {
    if (!redoStack.length || isRunning) return;
    playRedoSound();
    const nextState = createRedoState(undoStack, redoStack, board);
    setUndoStack(nextState.undoStack);
    setRedoStack(nextState.redoStack);
    restoreSnapshot(nextState.snapshot);
    setStatus({ key: 'redo' });
  };

  const handleKeyDown = useEffectEvent((event) => {
    const target = event.target;
    const isTyping = ['INPUT', 'SELECT', 'TEXTAREA'].includes(target?.tagName) || target?.isContentEditable;
    if (isTyping || isRunning || event.defaultPrevented || event.altKey || event.repeat) return;

    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undo();
    }

    if ((event.ctrlKey || event.metaKey) && (key === 'y' || (key === 'z' && event.shiftKey))) {
      event.preventDefault();
      redo();
    }
  });

  useEffect(() => {
    const listener = (event) => handleKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const loadPreset = (presetId) => {
    if (isRunning) return;
    playClickSound('action');
    if (presetId === 'custom') {
      setBoard({ ...board, preset: 'custom' });
      return;
    }
    pushHistory();
    const nextPreset = createPreset(presetId);
    restoreSnapshot(createBoard(nextPreset.grid, nextPreset.start, nextPreset.target, presetId));
    setStatus({ key: 'presetLoaded', preset: presetId });
  };

  const resetGrid = () => {
    if (isRunning) return;
    playResetSound();
    pushHistory();
    restoreSnapshot(createBoard());
    setStatus({ key: 'reset' });
  };

  const clearWalls = () => {
    if (isRunning) return;
    playResetSound();
    pushHistory();
    restoreSnapshot(createBoard(createGrid(startNode, targetNode), startNode, targetNode));
    setStatus({ key: 'wallsCleared' });
  };

  const clearPath = () => {
    if (isRunning) return;
    playResetSound();
    restoreSnapshot({ ...board, grid: cloneGridWithClearedSearch(grid) });
    setStatus({ key: 'pathCleared' });
  };

  const stopSearch = () => {
    runVersion.current += 1;
    setIsRunning(false);
    setBoard((current) => ({ ...current, grid: cloneGridWithClearedSearch(current.grid) }));
    clearResults();
    setStatus({ key: 'stopped' });
  };

  const visualize = async () => {
    if (isRunning) return;
    const version = ++runVersion.current;
    playSimulationStartSound();
    setIsRunning(true);
    setShowOnboarding(false);
    clearResults();
    setExplanationKey(algorithm);
    setStatus({ key: 'searching', algorithm });

    const preparedGrid = cloneGridWithClearedSearch(grid);
    setBoard({ ...board, grid: preparedGrid });
    const result = measureAlgorithm(algorithm, preparedGrid, startNode, targetNode);
    const delay = Math.max(5, BASE_DELAY - speed);
    const animationStartedAt = performance.now();

    const events = result.explorationEvents ?? result.visitedOrder.map((node) => ({ node, type: 'visited' }));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const explored = events.reduce((current, event) => applySearchType(current, event.node, event.type), preparedGrid);
      const finalGrid = result.path.reduce((current, node) => applySearchType(current, node, 'path'), explored);
      setBoard((current) => ({ ...current, grid: finalGrid }));
    } else {
      for (const event of events) {
        setBoard((current) => ({ ...current, grid: applySearchType(current.grid, event.node, event.type) }));
        await wait(delay);
        if (runVersion.current !== version) return;
      }

      for (const node of result.path) {
        setBoard((current) => ({ ...current, grid: applySearchType(current.grid, node, 'path') }));
        await wait(Math.max(8, delay * 1.6));
        if (runVersion.current !== version) return;
      }
    }

    const animationMs = Math.round(performance.now() - animationStartedAt);
    setStats({ ...getRunMetrics(result), animationMs });
    setStatus({ key: result.found ? 'found' : 'notFound', algorithm, count: result.pathLength });
    if (result.found) {
      playGoalReachedSound();
    } else {
      playNoPathSound();
    }
    setExplanationKey(result.found ? 'done' : 'noPath');
    setIsRunning(false);
  };

  const compareAlgorithms = () => {
    if (isRunning) return;
    playCompareSound();
    const preparedGrid = cloneGridWithClearedSearch(grid);
    const rows = algorithmIds.map((id) => {
      const result = measureAlgorithm(id, preparedGrid, startNode, targetNode);
      return { id, found: result.found, ...getRunMetrics(result) };
    });
    setComparisonRows(rows);
    setStatus({ key: 'compared' });
  };

  return (
    <main className={`app ${theme}`}>
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">{dictionary.app.eyebrow}</p>
          <div className="hero-title-row">
            <h1>{dictionary.app.title}</h1>
            <PathLabLogo />
          </div>
        </div>
        <div className="top-actions">
          <LanguageSwitch language={language} label={dictionary.app.languageSwitch} onChange={switchLanguage} />
          <button
            className="theme-toggle icon-theme-toggle"
            aria-label={theme === 'dark' ? dictionary.app.lightMode : dictionary.app.darkMode}
            title={theme === 'dark' ? dictionary.app.lightMode : dictionary.app.darkMode}
            disabled={isRunning}
            onClick={() => {
              playClickSound();
              setPreferences((current) => ({ ...current, theme: current.theme === 'dark' ? 'light' : 'dark' }));
            }}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </section>

      {showOnboarding && <Onboarding dictionary={dictionary} onDismiss={() => { playClickSound(); setShowOnboarding(false); }} />}

      <section className="workspace">
        <Controls
          dictionary={dictionary}
          algorithm={algorithm}
          tool={tool}
          speed={speed}
          preset={preset}
          isRunning={isRunning}
          onAlgorithmChange={(nextAlgorithm) => { playClickSound(); setAlgorithm(nextAlgorithm); }}
          onToolChange={(nextTool) => { playClickSound(); setTool(nextTool); }}
          onSpeedChange={(nextSpeed) => setPreferences((current) => ({ ...current, speed: nextSpeed }))}
          onPresetChange={loadPreset}
        />
        <div className="board-column">
          <GridBoard
            dictionary={dictionary}
            grid={grid}
            tool={tool}
            terrainCost={boardCost}
            isRunning={isRunning}
            onCellAction={updateCell}
            onHoverCell={setHoveredNode}
            onLeaveGrid={() => setHoveredNode(null)}
          />
          <ActionPanel
            dictionary={dictionary}
            isRunning={isRunning}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            statusMessage={statusMessage}
            onRun={visualize}
            onStop={stopSearch}
            onCompare={compareAlgorithms}
            onUndo={undo}
            onRedo={redo}
            onClearPath={clearPath}
            onClearWalls={clearWalls}
            onReset={resetGrid}
          />
        </div>
        <StatsPanel
          dictionary={dictionary}
          activeAlgorithm={activeAlgorithm}
          stats={stats}
          wallCount={wallCount}
          hoveredCell={hoveredCell}
          liveExplanation={dictionary.live[explanationKey]}
        />
      </section>

      <ComparePanel dictionary={dictionary} rows={comparisonRows} />
      <footer className="app-footer">
        <span>{dictionary.app.localProcessing}</span>
        <a href={language === 'en' ? './privacy-en.html' : PRIVACY_URL}>{dictionary.app.privacy}</a>
      </footer>
    </main>
  );
}
