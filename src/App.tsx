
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

const MIN_SIZE = 20;

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [tool, setTool] = useState<"select" | "room">("select");
  const [roomName] = useState("新しい部屋");

  const [drawing, setDrawing] = useState<Room | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const [stageSize] = useState({ width: 1000, height: 700 });

  const groupRefs = useRef<Record<number, Konva.Group | null>>({});
  const transformerRef = useRef<Konva.Transformer>(null);

  const roomsRef = useRef(rooms);
  const selectedRef = useRef(selectedIds);

  const drawStartRef = useRef<Point | null>(null);
  const marqueeStartRef = useRef<Point | null>(null);
  const additiveMarqueeRef = useRef(false);

  const dragOriginsRef = useRef<Record<number, Point>>({});
  const clipboardRef = useRef<Room[]>([]);

  const undoRef = useRef<Room[][]>([]);
  const redoRef = useRef<Room[][]>([]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    selectedRef.current = selectedIds;
  }, [selectedIds]);

  function select(ids: number[]) {
    const unique = [...new Set(ids)];
    selectedRef.current = unique;
    setSelectedIds(unique);
  }

  function commit(next: Room[]) {
    undoRef.current.push(
      roomsRef.current.map((room) => ({ ...room }))
    );

    if (undoRef.current.length > 100) {
      undoRef.current.shift();
    }

    redoRef.current = [];
    roomsRef.current = next;
    setRooms(next);
  }

  function updateRoom(id: number, changes: Partial<Room>) {
    commit(
      roomsRef.current.map((room) =>
        room.id === id ? { ...room, ...changes } : room
      )
    );
  }

  function undo() {
    const previous = undoRef.current.pop();
    if (!previous) return;

    redoRef.current.push(
      roomsRef.current.map((room) => ({ ...room }))
    );

    roomsRef.current = previous;
    setRooms(previous);

    select(
      selectedRef.current.filter((id) =>
        previous.some((room) => room.id === id)
      )
    );
  }

  function redo() {
    const next = redoRef.current.pop();
    if (!next) return;

    undoRef.current.push(
      roomsRef.current.map((room) => ({ ...room }))
    );

    roomsRef.current = next;
    setRooms(next);

    select(
      selectedRef.current.filter((id) =>
        next.some((room) => room.id === id)
      )
    );
  }

  
function deleteSelected() {
  const ids = selectedRef.current;
  if (ids.length === 0) return;

  const deleting = new Set(ids);

  commit(
    roomsRef.current.filter((room) => !deleting.has(room.id))
  );

  select([]);
}

function moveSelected(dx: number, dy: number) {
  const ids = selectedRef.current;

  if (ids.length === 0) return;

  const selectedSet = new Set(ids);

  const next = roomsRef.current.map((room) => {
    if (!selectedSet.has(room.id)) return room;

    return {
      ...room,
      x: room.x + dx,
      y: room.y + dy,
    };
  });

  commit(next);
}

  function copySelected() {
    clipboardRef.current = roomsRef.current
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

    commit([...roomsRef.current, ...copies]);
    select(copies.map((room) => room.id));

    clipboardRef.current = copies.map((room) => ({ ...room }));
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

  if (key === "arrowleft") {
    moveSelected(-step, 0);
  } else if (key === "arrowright") {
    moveSelected(step, 0);
  } else if (key === "arrowup") {
    moveSelected(0, -step);
  } else if (key === "arrowdown") {
    moveSelected(0, step);
  }

  return;
}
 if (key === "escape") {
        select([]);
        setMarquee(null);
        setDrawing(null);
        setTool("select");
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  });

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;

    const nodes = selectedIds
      .map((id) => groupRefs.current[id])
      .filter((node): node is Konva.Group => Boolean(node));

    transformer.nodes(nodes);
    transformer.getLayer()?.batchDraw();
  }, [selectedIds, rooms]);

  function getPointer(e: any): Point | null {
    return e.target.getStage()?.getPointerPosition() ?? null;
  }

  function handleStageDown(e: any) {
    const stage = e.target.getStage();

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

    if (!e.evt.shiftKey) select([]);

    setMarquee({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
    });
  }

  function handleStageMove(e: any) {
    const pos = getPointer(e);
    if (!pos) return;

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
      if (
        drawing.width >= MIN_SIZE &&
        drawing.height >= MIN_SIZE
      ) {
        const room = {
          ...drawing,
          id: Date.now(),
        };

        commit([...roomsRef.current, room]);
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

      const hits = roomsRef.current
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

  // 複数選択中、選択済みの部屋をクリックした場合は
  // 選択状態を維持する（まとめて移動するため）
  if (!shift && current.includes(id) && current.length > 1) {
    return;
  }

  if (!shift) {
    select([id]);
    return;
  }

  if (current.includes(id)) {
    select(current.filter((item) => item !== id));
  } else {
    select([...current, id]);
  }
}


  function handleDragStart(id: number) {
    const movingIds = selectedRef.current.includes(id)
      ? selectedRef.current
      : [id];

    if (!selectedRef.current.includes(id)) {
      select([id]);
    }

    const origins: Record<number, Point> = {};

    movingIds.forEach((itemId) => {
      const node = groupRefs.current[itemId];
      if (node) {
        origins[itemId] = {
          x: node.x(),
          y: node.y(),
        };
      }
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
      if (other) {
        other.position({
          x: point.x + dx,
          y: point.y + dy,
        });
      }
    });

    node.getLayer()?.batchDraw();
  }

  function handleDragEnd() {
    const origins = dragOriginsRef.current;

    const next = roomsRef.current.map((room) => {
      const node = groupRefs.current[room.id];
      if (!origins[room.id] || !node) return room;

      return {
        ...room,
        x: node.x(),
        y: node.y(),
      };
    });

    if (Object.keys(origins).length > 0) {
      commit(next);
    }

    dragOriginsRef.current = {};
  }

  function handleTransformEnd() {
    const next = roomsRef.current.map((room) => {
      const node = groupRefs.current[room.id];
      if (!node || !selectedRef.current.includes(room.id)) {
        return room;
      }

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

    commit(next);
  }

  const selectedRooms = rooms.filter((room) =>
    selectedIds.includes(room.id)
  );

  const selectedRoom =
    selectedRooms.length === 1 ? selectedRooms[0] : null;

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
            setTool("room");
          }}
        >
          ＋ 部屋
        </button>

        <button disabled>壁</button>
        <button disabled>扉</button>
        <button disabled>窓</button>
        <button disabled>テキスト</button>
        <button disabled>パーツ</button>

        <span className="toolbar-help">
          Shift＋クリック：複数選択　｜　ドラッグ：範囲選択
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
                : `${selectedIds.length} 個選択中`}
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
                cursor: tool === "room" ? "crosshair" : "default",
              }}
            >
              <Layer>
                {Array.from({ length: 60 }, (_, i) => (
                  <Line
                    key={`v${i}`}
                    points={[
                      i * 25,
                      0,
                      i * 25,
                      stageSize.height,
                    ]}
                    stroke="#e8e8e8"
                    strokeWidth={1}
                    listening={false}
                  />
                ))}

                {Array.from({ length: 40 }, (_, i) => (
                  <Line
                    key={`h${i}`}
                    points={[
                      0,
                      i * 25,
                      stageSize.width,
                      i * 25,
                    ]}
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
                      handleDragMove(
                        room.id,
                        e.target as Konva.Group
                      )
                    }
                    onDragEnd={handleDragEnd}
                  >
                    <Rect
                      width={room.width}
                      height={room.height}
                      fill="#ffffff"
                      stroke={
                        selectedIds.includes(room.id)
                          ? "#277db5"
                          : "#333333"
                      }
                      strokeWidth={
                        selectedIds.includes(room.id) ? 3 : 2
                      }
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

                <Transformer
                  ref={transformerRef}
                  rotateEnabled={false}
                  keepRatio={false}
                  anchorSize={8}
                  borderStroke="#277db5"
                  anchorStroke="#277db5"
                  anchorFill="#ffffff"
                  boundBoxFunc={(oldBox, newBox) =>
                    newBox.width < MIN_SIZE ||
                    newBox.height < MIN_SIZE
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
                  updateRoom(selectedRoom.id, {
                    name: e.target.value,
                  })
                }
              />

              <label>位置 X</label>
              <input
                type="number"
                value={Math.round(selectedRoom.x)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, {
                    x: Number(e.target.value),
                  })
                }
              />

              <label>位置 Y</label>
              <input
                type="number"
                value={Math.round(selectedRoom.y)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, {
                    y: Number(e.target.value),
                  })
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

              <button
                className="delete-button"
                onClick={deleteSelected}
              >
                部屋を削除
              </button>
            </>
          ) : selectedRooms.length > 1 ? (
            <>
              <p>{selectedRooms.length} 個の部屋を選択中</p>

              <p className="hint">
                選択した部屋はまとめて移動・サイズ変更できます。
              </p>

              <button
                className="delete-button"
                onClick={deleteSelected}
              >
                選択した部屋を削除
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
        CoC Map Studio　｜　2D編集　｜　{rooms.length} 部屋
       　｜　Ctrl+Z：元に戻す　Ctrl+Y：やり直し
      </footer>
    </div>
  );
}
