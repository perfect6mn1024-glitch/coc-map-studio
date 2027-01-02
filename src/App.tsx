
import { useEffect, useRef, useState } from "react";
import {
  Stage,
  Layer,
  Rect,
  Text,
  Line,
  Group,
  Transformer,
} from "react-konva";
import Konva from "konva";
import "./App.css";

type Room = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
};

type Point = { x: number; y: number };
type WallType = "exterior" | "interior";

type WallNode = {
  id: string;
  x: number;
  y: number;
};

type Wall = {
  id: string;
  startNodeId: string;
  endNodeId: string;
  type: WallType;
  thickness: number;
};

type DocumentState = {
  rooms: Room[];
  nodes: WallNode[];
  walls: Wall[];
};

const MIN_SIZE = 20;
const WALL_SNAP_DISTANCE = 14;

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cloneDocument(document: DocumentState): DocumentState {
  return {
    rooms: document.rooms.map((room) => ({ ...room })),
    nodes: document.nodes.map((node) => ({ ...node })),
    walls: document.walls.map((wall) => ({ ...wall })),
  };
}

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [nodes, setNodes] = useState<WallNode[]>([]);
  const [walls, setWalls] = useState<Wall[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedWallIds, setSelectedWallIds] = useState<string[]>([]);
  const [tool, setTool] = useState<"select" | "room" | "wall">("select");
  const [roomName] = useState("新しい部屋");
  const [wallType, setWallType] = useState<WallType>("exterior");
  const [wallThickness, setWallThickness] = useState(16);

  const [drawing, setDrawing] = useState<Room | null>(null);
  const [wallPoints, setWallPoints] = useState<Point[]>([]);
  const [wallPointer, setWallPointer] = useState<Point | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const [stageSize] = useState({ width: 1000, height: 700 });

  const groupRefs = useRef<Record<number, Konva.Group | null>>({});
  const transformerRef = useRef<Konva.Transformer>(null);

  const documentRef = useRef<DocumentState>({
    rooms: [],
    nodes: [],
    walls: [],
  });
  const selectedRef = useRef(selectedIds);
  const selectedWallRef = useRef(selectedWallIds);

  const drawStartRef = useRef<Point | null>(null);
  const marqueeStartRef = useRef<Point | null>(null);
  const additiveMarqueeRef = useRef(false);
  const dragOriginsRef = useRef<Record<number, Point>>({});
  const clipboardRef = useRef<Room[]>([]);
  const undoRef = useRef<DocumentState[]>([]);
  const redoRef = useRef<DocumentState[]>([]);

  function applyDocument(next: DocumentState) {
    const copy = cloneDocument(next);
    documentRef.current = copy;
    setRooms(copy.rooms);
    setNodes(copy.nodes);
    setWalls(copy.walls);
  }

  function commit(next: DocumentState) {
    undoRef.current.push(cloneDocument(documentRef.current));
    if (undoRef.current.length > 100) undoRef.current.shift();
    redoRef.current = [];
    applyDocument(next);
  }

  function select(ids: number[]) {
    const unique = [...new Set(ids)];
    selectedRef.current = unique;
    setSelectedIds(unique);
    selectedWallRef.current = [];
    setSelectedWallIds([]);
  }

  function selectWalls(ids: string[]) {
    const unique = [...new Set(ids)];
    selectedWallRef.current = unique;
    setSelectedWallIds(unique);
    selectedRef.current = [];
    setSelectedIds([]);
  }

  function updateRoom(id: number, changes: Partial<Room>) {
    const current = documentRef.current;
    commit({
      ...current,
      rooms: current.rooms.map((room) =>
        room.id === id ? { ...room, ...changes } : room
      ),
    });
  }

  function updateWall(id: string, changes: Partial<Wall>) {
    const current = documentRef.current;
    commit({
      ...current,
      walls: current.walls.map((wall) =>
        wall.id === id ? { ...wall, ...changes } : wall
      ),
    });
  }

  function undo() {
    const previous = undoRef.current.pop();
    if (!previous) return;
    redoRef.current.push(cloneDocument(documentRef.current));
    applyDocument(previous);
    const validWallIds = selectedWallRef.current.filter((id) =>
      previous.walls.some((wall) => wall.id === id)
    );
    if (validWallIds.length > 0) {
      selectWalls(validWallIds);
    } else {
      select(
        selectedRef.current.filter((id) =>
          previous.rooms.some((room) => room.id === id)
        )
      );
    }
  }

  function redo() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(cloneDocument(documentRef.current));
    applyDocument(next);
    const validWallIds = selectedWallRef.current.filter((id) =>
      next.walls.some((wall) => wall.id === id)
    );
    if (validWallIds.length > 0) {
      selectWalls(validWallIds);
    } else {
      select(
        selectedRef.current.filter((id) =>
          next.rooms.some((room) => room.id === id)
        )
      );
    }
  }

  function deleteSelected() {
    const roomIds = new Set(selectedRef.current);
    const wallIds = new Set(selectedWallRef.current);
    if (roomIds.size === 0 && wallIds.size === 0) return;

    const current = documentRef.current;
    const nextWalls = current.walls.filter((wall) => !wallIds.has(wall.id));
    const usedNodeIds = new Set<string>();
    nextWalls.forEach((wall) => {
      usedNodeIds.add(wall.startNodeId);
      usedNodeIds.add(wall.endNodeId);
    });

    commit({
      rooms: current.rooms.filter((room) => !roomIds.has(room.id)),
      walls: nextWalls,
      nodes: current.nodes.filter((node) => usedNodeIds.has(node.id)),
    });
    select([]);
    selectWalls([]);
  }

  function moveSelected(dx: number, dy: number) {
    const ids = new Set(selectedRef.current);
    if (ids.size === 0) return;
    const current = documentRef.current;
    commit({
      ...current,
      rooms: current.rooms.map((room) =>
        ids.has(room.id)
          ? { ...room, x: room.x + dx, y: room.y + dy }
          : room
      ),
    });
  }

  function copySelected() {
    clipboardRef.current = documentRef.current.rooms
      .filter((room) => selectedRef.current.includes(room.id))
      .map((room) => ({ ...room }));
  }

  function pasteSelected() {
    if (clipboardRef.current.length === 0) return;
    const copies = clipboardRef.current.map((room) => ({
      ...room,
      id: Date.now() + Math.floor(Math.random() * 1000000),
      x: room.x + 25,
      y: room.y + 25,
      name: `${room.name} のコピー`,
    }));
    const current = documentRef.current;
    commit({ ...current, rooms: [...current.rooms, ...copies] });
    select(copies.map((room) => room.id));
    clipboardRef.current = copies.map((room) => ({ ...room }));
  }

  function getSnappedPoint(point: Point): Point {
    const currentNodes = documentRef.current.nodes;
    let nearest: WallNode | null = null;
    let nearestDistance = WALL_SNAP_DISTANCE;

    for (const node of currentNodes) {
      const distance = Math.hypot(point.x - node.x, point.y - node.y);
      if (distance <= nearestDistance) {
        nearest = node;
        nearestDistance = distance;
      }
    }

    return nearest ? { x: nearest.x, y: nearest.y } : point;
  }

  function finishWallDrawing() {
    if (wallPoints.length < 2) {
      setWallPoints([]);
      setWallPointer(null);
      return;
    }

    const current = documentRef.current;
    const nextNodes = [...current.nodes];
    const pointNodeIds: string[] = [];

    for (const point of wallPoints) {
      const existing = nextNodes.find(
        (node) =>
          Math.hypot(point.x - node.x, point.y - node.y) <= WALL_SNAP_DISTANCE
      );
      const node = existing ?? {
        id: makeId("node"),
        x: point.x,
        y: point.y,
      };
      if (!existing) nextNodes.push(node);
      if (pointNodeIds[pointNodeIds.length - 1] !== node.id) {
        pointNodeIds.push(node.id);
      }
    }

    const newWalls: Wall[] = [];
    for (let i = 0; i < pointNodeIds.length - 1; i += 1) {
      newWalls.push({
        id: makeId("wall"),
        startNodeId: pointNodeIds[i],
        endNodeId: pointNodeIds[i + 1],
        type: wallType,
        thickness: wallThickness,
      });
    }

    if (newWalls.length > 0) {
      commit({
        ...current,
        nodes: nextNodes,
        walls: [...current.walls, ...newWalls],
      });
      selectWalls(newWalls.map((wall) => wall.id));
    }
    setWallPoints([]);
    setWallPointer(null);
    setTool("select");
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (typing) return;

      const key = event.key.toLowerCase();
      const command = event.ctrlKey || event.metaKey;

      if (command && key === "z") {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
        return;
      }
      if (command && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (command && key === "c") {
        event.preventDefault();
        copySelected();
        return;
      }
      if (command && key === "v") {
        event.preventDefault();
        pasteSelected();
        return;
      }
      if (key === "enter" && tool === "wall") {
        event.preventDefault();
        finishWallDrawing();
        return;
      }
      if (key === "delete" || key === "backspace") {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (
        key === "arrowleft" ||
        key === "arrowright" ||
        key === "arrowup" ||
        key === "arrowdown"
      ) {
        if (selectedRef.current.length === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        if (key === "arrowleft") moveSelected(-step, 0);
        else if (key === "arrowright") moveSelected(step, 0);
        else if (key === "arrowup") moveSelected(0, -step);
        else moveSelected(0, step);
        return;
      }
      if (key === "escape") {
        select([]);
        selectWalls([]);
        setMarquee(null);
        setDrawing(null);
        setWallPoints([]);
        setWallPointer(null);
        drawStartRef.current = null;
        marqueeStartRef.current = null;
        setTool("select");
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  });

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const nodesForTransform = selectedIds
      .map((id) => groupRefs.current[id])
      .filter((node): node is Konva.Group => Boolean(node));
    transformer.nodes(nodesForTransform);
    transformer.getLayer()?.batchDraw();
  }, [selectedIds, rooms]);

  function getPointer(e: any): Point | null {
    return e.target.getStage()?.getPointerPosition() ?? null;
  }

  function handleStageDown(e: any) {
    const stage = e.target.getStage();

    if (tool === "wall") {
      if (e.target !== stage) return;
      const pos = getPointer(e);
      if (!pos) return;
      const snapped = getSnappedPoint(pos);
      setWallPoints((current) => [...current, snapped]);
      setWallPointer(snapped);
      return;
    }

    if (tool === "room") {
      if (e.target !== stage) return;
      const pos = getPointer(e);
      if (!pos) return;
      drawStartRef.current = pos;
      setDrawing({
        id: -1,
        x: pos.x,
        y: pos.y,
        width: 0,
        height: 0,
        name: roomName,
      });
      return;
    }

    if (e.target !== stage) return;
    const pos = getPointer(e);
    if (!pos) return;
    marqueeStartRef.current = pos;
    additiveMarqueeRef.current = Boolean(e.evt.shiftKey);
    if (!e.evt.shiftKey) {
      select([]);
      selectWalls([]);
    }
    setMarquee({ x: pos.x, y: pos.y, width: 0, height: 0 });
  }

  function handleStageMove(e: any) {
    const pos = getPointer(e);
    if (!pos) return;

    if (tool === "wall") {
      if (wallPoints.length > 0) setWallPointer(getSnappedPoint(pos));
      return;
    }

    if (tool === "room" && drawing) {
      const start = drawStartRef.current;
      if (!start) return;
      setDrawing({
        id: -1,
        x: Math.min(start.x, pos.x),
        y: Math.min(start.y, pos.y),
        width: Math.abs(pos.x - start.x),
        height: Math.abs(pos.y - start.y),
        name: roomName,
      });
      return;
    }

    if (marqueeStartRef.current) {
      const start = marqueeStartRef.current;
      setMarquee({
        x: Math.min(start.x, pos.x),
        y: Math.min(start.y, pos.y),
        width: Math.abs(pos.x - start.x),
        height: Math.abs(pos.y - start.y),
      });
    }
  }

  function handleStageUp() {
    if (tool === "room" && drawing) {
      if (drawing.width >= MIN_SIZE && drawing.height >= MIN_SIZE) {
        const room = { ...drawing, id: Date.now() };
        const current = documentRef.current;
        commit({ ...current, rooms: [...current.rooms, room] });
        select([room.id]);
      }
      setDrawing(null);
      drawStartRef.current = null;
      setTool("select");
      return;
    }

    if (marquee && marqueeStartRef.current) {
      const left = marquee.x;
      const top = marquee.y;
      const right = marquee.x + marquee.width;
      const bottom = marquee.y + marquee.height;
      const hits = documentRef.current.rooms
        .filter(
          (room) =>
            room.x < right &&
            room.x + room.width > left &&
            room.y < bottom &&
            room.y + room.height > top
        )
        .map((room) => room.id);
      if (additiveMarqueeRef.current) {
        select([...selectedRef.current, ...hits]);
      } else {
        select(hits);
      }
    }
    marqueeStartRef.current = null;
    additiveMarqueeRef.current = false;
    setMarquee(null);
  }

  function handleRoomSelect(id: number, shift: boolean) {
    const current = selectedRef.current;
    if (!shift && current.includes(id) && current.length > 1) return;
    if (!shift) {
      select([id]);
      return;
    }
    if (current.includes(id)) select(current.filter((item) => item !== id));
    else select([...current, id]);
  }

  function handleWallSelect(id: string, shift: boolean) {
    const current = selectedWallRef.current;
    if (!shift) {
      selectWalls([id]);
      return;
    }
    if (current.includes(id)) {
      selectWalls(current.filter((item) => item !== id));
    } else {
      selectWalls([...current, id]);
    }
  }

  function handleDragStart(id: number) {
    const movingIds = selectedRef.current.includes(id)
      ? selectedRef.current
      : [id];
    if (!selectedRef.current.includes(id)) select([id]);

    const origins: Record<number, Point> = {};
    movingIds.forEach((itemId) => {
      const node = groupRefs.current[itemId];
      if (node) origins[itemId] = { x: node.x(), y: node.y() };
    });
    dragOriginsRef.current = origins;
  }

  function handleDragMove(id: number, node: Konva.Group) {
    const origin = dragOriginsRef.current[id];
    if (!origin) return;
    const dx = node.x() - origin.x;
    const dy = node.y() - origin.y;
    Object.entries(dragOriginsRef.current).forEach(([key, point]) => {
      const otherId = Number(key);
      if (otherId === id) return;
      const other = groupRefs.current[otherId];
      if (other) other.position({ x: point.x + dx, y: point.y + dy });
    });
    node.getLayer()?.batchDraw();
  }

  function handleDragEnd() {
    const origins = dragOriginsRef.current;
    const current = documentRef.current;
    const nextRooms = current.rooms.map((room) => {
      const node = groupRefs.current[room.id];
      if (!origins[room.id] || !node) return room;
      return { ...room, x: node.x(), y: node.y() };
    });
    if (Object.keys(origins).length > 0) {
      commit({ ...current, rooms: nextRooms });
    }
    dragOriginsRef.current = {};
  }

  function handleTransformEnd() {
    const current = documentRef.current;
    const nextRooms = current.rooms.map((room) => {
      const node = groupRefs.current[room.id];
      if (!node || !selectedRef.current.includes(room.id)) return room;
      const updated = {
        ...room,
        x: node.x(),
        y: node.y(),
        width: Math.max(MIN_SIZE, room.width * node.scaleX()),
        height: Math.max(MIN_SIZE, room.height * node.scaleY()),
      };
      node.scaleX(1);
      node.scaleY(1);
      return updated;
    });
    commit({ ...current, rooms: nextRooms });
  }

  const selectedRooms = rooms.filter((room) => selectedIds.includes(room.id));
  const selectedRoom = selectedRooms.length === 1 ? selectedRooms[0] : null;
  const selectedWalls = walls.filter((wall) => selectedWallIds.includes(wall.id));
  const selectedWall = selectedWalls.length === 1 ? selectedWalls[0] : null;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">CoC Map Studio</div>
        <div className="top-actions">
          <button>新規</button>
          <button>開く</button>
          <button className="save-button">保存</button>
        </div>
      </header>

      <nav className="toolbar">
        <button
          className={tool === "select" ? "active" : ""}
          onClick={() => setTool("select")}
        >
          選択
        </button>
        <button
          className={tool === "room" ? "active" : ""}
          onClick={() => {
            select([]);
            selectWalls([]);
            setTool("room");
          }}
        >
          ＋ 部屋
        </button>
        <button
          className={tool === "wall" ? "active" : ""}
          onClick={() => {
            select([]);
            selectWalls([]);
            setTool("wall");
            setWallPoints([]);
          }}
        >
          ／ 壁
        </button>

        {tool === "wall" && (
          <>
            <span className="wall-tool-label">壁種：</span>
            <button
              className={wallType === "exterior" ? "active" : ""}
              onClick={() => setWallType("exterior")}
            >
              外壁
            </button>
            <button
              className={wallType === "interior" ? "active" : ""}
              onClick={() => setWallType("interior")}
            >
              内壁
            </button>
          </>
        )}

        <button disabled>扉</button>
        <button disabled>窓</button>
        <button disabled>テキスト</button>
        <button disabled>パーツ</button>
        <span className="toolbar-help">
          {tool === "wall"
            ? "クリックで折れ点を追加　｜　既存の壁端に吸着　｜　Enter：確定　Esc：取消"
            : "Shift＋クリック：複数選択　｜　ドラッグ：範囲選択"}
        </span>
      </nav>

      <main className="workspace">
        <aside className="sidebar">
          <h3>マップ構成</h3>
          <div className="tree-item">▾ マップ 1</div>
          <div className="tree-item indent">▾ 1階</div>
          {rooms.map((room, index) => (
            <button
              key={room.id}
              className={`room-item ${
                selectedIds.includes(room.id) ? "selected" : ""
              }`}
              onClick={(e) => {
                handleRoomSelect(room.id, e.shiftKey);
                setTool("select");
              }}
            >
              {String(index + 1).padStart(2, "0")}　{room.name}
            </button>
          ))}
        </aside>

        <section className="canvas-area">
          <div className="canvas-heading">
            <span>1階　/　編集キャンバス</span>
            <span>
              {tool === "room"
                ? "部屋をドラッグして描画"
                : tool === "wall"
                ? `${wallPoints.length} 点入力中`
                : `${selectedIds.length + selectedWallIds.length} 個選択中`}
            </span>
          </div>

          <div className="canvas-frame">
            <Stage
              width={stageSize.width}
              height={stageSize.height}
              onMouseDown={handleStageDown}
              onMouseMove={handleStageMove}
              onMouseUp={handleStageUp}
              onTouchStart={handleStageDown}
              onTouchMove={handleStageMove}
              onTouchEnd={handleStageUp}
              style={{
                cursor: tool === "select" ? "default" : "crosshair",
              }}
            >
              <Layer>
                {Array.from({ length: 60 }, (_, i) => (
                  <Line
                    key={`v${i}`}
                    points={[i * 25, 0, i * 25, stageSize.height]}
                    stroke="#e8e8e8"
                    strokeWidth={1}
                    listening={false}
                  />
                ))}
                {Array.from({ length: 40 }, (_, i) => (
                  <Line
                    key={`h${i}`}
                    points={[0, i * 25, stageSize.width, i * 25]}
                    stroke="#e8e8e8"
                    strokeWidth={1}
                    listening={false}
                  />
                ))}

                {rooms.map((room, index) => (
                  <Group
                    key={room.id}
                    ref={(node) => {
                      groupRefs.current[room.id] = node;
                    }}
                    x={room.x}
                    y={room.y}
                    draggable={tool === "select"}
                    onMouseDown={(e) =>
                      handleRoomSelect(room.id, e.evt.shiftKey)
                    }
                    onDragStart={() => handleDragStart(room.id)}
                    onDragMove={(e) =>
                      handleDragMove(room.id, e.target as Konva.Group)
                    }
                    onDragEnd={handleDragEnd}
                  >
                    <Rect
                      width={room.width}
                      height={room.height}
                      fill="#ffffff"
                      stroke={
                        selectedIds.includes(room.id) ? "#277db5" : "#333333"
                      }
                      strokeWidth={selectedIds.includes(room.id) ? 3 : 2}
                    />
                    <Text
                      x={0}
                      y={12}
                      width={room.width}
                      text={`${String(index + 1).padStart(2, "0")}\n${room.name}`}
                      fontSize={16}
                      align="center"
                      fill="#333333"
                      listening={false}
                    />
                  </Group>
                ))}

                {walls.map((wall) => {
                  const start = nodeById.get(wall.startNodeId);
                  const end = nodeById.get(wall.endNodeId);
                  if (!start || !end) return null;
                  const isSelected = selectedWallIds.includes(wall.id);
                  return (
                    <Line
                      key={wall.id}
                      points={[start.x, start.y, end.x, end.y]}
                      stroke={
                        isSelected
                          ? "#277db5"
                          : wall.type === "exterior"
                          ? "#333333"
                          : "#777777"
                      }
                      strokeWidth={isSelected ? wall.thickness + 4 : wall.thickness}
                      lineCap="square"
                      hitStrokeWidth={20}
                      onMouseDown={(e) => {
                        e.cancelBubble = true;
                        handleWallSelect(wall.id, e.evt.shiftKey);
                      }}
                      onTap={(e) => {
                        e.cancelBubble = true;
                        handleWallSelect(wall.id, false);
                      }}
                    />
                  );
                })}

                {tool === "wall" && wallPoints.length > 0 && (
                  <Line
                    points={[
                      ...wallPoints.flatMap((point) => [point.x, point.y]),
                      ...(wallPointer
                        ? [wallPointer.x, wallPointer.y]
                        : []),
                    ]}
                    stroke={wallType === "exterior" ? "#333333" : "#777777"}
                    strokeWidth={wallThickness}
                    dash={[8, 5]}
                    lineCap="square"
                    listening={false}
                  />
                )}

                <Transformer
                  ref={transformerRef}
                  rotateEnabled={false}
                  keepRatio={false}
                  anchorSize={8}
                  borderStroke="#277db5"
                  anchorStroke="#277db5"
                  anchorFill="#ffffff"
                  boundBoxFunc={(oldBox, newBox) =>
                    newBox.width < MIN_SIZE || newBox.height < MIN_SIZE
                      ? oldBox
                      : newBox
                  }
                  onTransformEnd={handleTransformEnd}
                />

                {drawing && (
                  <Rect
                    x={drawing.x}
                    y={drawing.y}
                    width={drawing.width}
                    height={drawing.height}
                    fill="rgba(65, 130, 180, 0.15)"
                    stroke="#397ca8"
                    dash={[5, 4]}
                    strokeWidth={2}
                    listening={false}
                  />
                )}
                {marquee && (
                  <Rect
                    {...marquee}
                    fill="rgba(39, 125, 181, 0.10)"
                    stroke="#277db5"
                    dash={[4, 3]}
                    strokeWidth={1}
                    listening={false}
                  />
                )}
              </Layer>
            </Stage>
          </div>
        </section>

        <aside className="properties">
          <h3>プロパティ</h3>

          {selectedRoom ? (
            <>
              <label>部屋名称</label>
              <input
                value={selectedRoom.name}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { name: e.target.value })
                }
              />
              <label>位置 X</label>
              <input
                type="number"
                value={Math.round(selectedRoom.x)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { x: Number(e.target.value) })
                }
              />
              <label>位置 Y</label>
              <input
                type="number"
                value={Math.round(selectedRoom.y)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { y: Number(e.target.value) })
                }
              />
              <label>幅</label>
              <input
                type="number"
                value={Math.round(selectedRoom.width)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, {
                    width: Math.max(MIN_SIZE, Number(e.target.value)),
                  })
                }
              />
              <label>高さ</label>
              <input
                type="number"
                value={Math.round(selectedRoom.height)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, {
                    height: Math.max(MIN_SIZE, Number(e.target.value)),
                  })
                }
              />
              <button className="delete-button" onClick={deleteSelected}>
                部屋を削除
              </button>
            </>
          ) : selectedRooms.length > 1 ? (
            <>
              <p>{selectedRooms.length} 個の部屋を選択中</p>
              <p className="hint">
                選択した部屋はまとめて移動・サイズ変更できます。
              </p>
              <button className="delete-button" onClick={deleteSelected}>
                選択した部屋を削除
              </button>
            </>
          ) : selectedWall ? (
            <>
              <label>壁の種類</label>
              <select
                value={selectedWall.type}
                onChange={(e) =>
                  updateWall(selectedWall.id, {
                    type: e.target.value as WallType,
                  })
                }
              >
                <option value="exterior">外壁</option>
                <option value="interior">内壁</option>
              </select>
              <label>壁の太さ</label>
              <input
                type="number"
                min="1"
                max="100"
                value={selectedWall.thickness}
                onChange={(e) =>
                  updateWall(selectedWall.id, {
                    thickness: Math.max(1, Math.min(100, Number(e.target.value))),
                  })
                }
              />
              <p className="hint">
                壁の端点同士は自動的に接続されます。立体的な厚みや壁の途中への接続は今後の実装項目です。
              </p>
              <button className="delete-button" onClick={deleteSelected}>
                壁を削除
              </button>
            </>
          ) : selectedWalls.length > 1 ? (
            <>
              <p>{selectedWalls.length} 本の壁を選択中</p>
              <button className="delete-button" onClick={deleteSelected}>
                選択した壁を削除
              </button>
            </>
          ) : (
            <p className="hint">
              オブジェクトを選択すると、ここに設定が表示されます。
            </p>
          )}
        </aside>
      </main>

      <footer className="statusbar">
        CoC Map Studio　｜　2D編集　｜　{rooms.length} 部屋　｜　{walls.length} 壁
       　｜　Ctrl+Z：元に戻す　Ctrl+Y：やり直し
      </footer>
    </div>
  );
}
