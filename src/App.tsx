
import { useState } from "react";
import {
  Stage,
  Layer,
  Rect,
  Text,
  Line,
} from "react-konva";
import "./App.css";

type Room = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
};

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tool, setTool] = useState<"select" | "room">("select");
  const [roomName, setRoomName] = useState("新しい部屋");

  const [drawing, setDrawing] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const [start, setStart] = useState<{ x: number; y: number } | null>(null);

  const [stageSize, setStageSize] = useState({
    width: 1000,
    height: 700,
  });

  function handleMouseDown(e: any) {
    if (tool !== "room") return;

    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;

    setStart(pos);
    setDrawing({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
    });
  }

  function handleMouseMove(e: any) {
    if (!start || !drawing) return;

    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;

    setDrawing({
      x: Math.min(start.x, pos.x),
      y: Math.min(start.y, pos.y),
      width: Math.abs(pos.x - start.x),
      height: Math.abs(pos.y - start.y),
    });
  }

  function handleMouseUp() {
    if (!drawing || !start) return;

    if (drawing.width > 20 && drawing.height > 20) {
      const id = Date.now();

      setRooms((prev) => [
        ...prev,
        {
          id,
          ...drawing,
          name: roomName,
        },
      ]);

      setSelectedId(id);
    }

    setDrawing(null);
    setStart(null);
    setTool("select");
  }

  function updateRoom(id: number, changes: Partial<Room>) {
    setRooms((prev) =>
      prev.map((room) =>
        room.id === id ? { ...room, ...changes } : room
      )
    );
  }

  function deleteSelected() {
    setRooms((prev) => prev.filter((room) => room.id !== selectedId));
    setSelectedId(null);
  }

  const selectedRoom = rooms.find(
    (room) => room.id === selectedId
  );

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
          onClick={() => setTool("room")}
        >
          ＋ 部屋
        </button>
        <button disabled>壁</button>
        <button disabled>扉</button>
        <button disabled>窓</button>
        <button disabled>テキスト</button>
        <button disabled>パーツ</button>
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
                selectedId === room.id ? "selected" : ""
              }`}
              onClick={() => {
                setSelectedId(room.id);
                setTool("select");
              }}
            >
              {String(index + 1).padStart(2, "0")}　
              {room.name}
            </button>
          ))}
        </aside>

        <section className="canvas-area">
          <div className="canvas-heading">
            <span>1階　/　編集キャンバス</span>
            <span>{tool === "room" ? "部屋を描画できます" : "選択モード"}</span>
          </div>

          <div className="canvas-frame">
            <Stage
              width={stageSize.width}
              height={stageSize.height}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              style={{
                cursor: tool === "room" ? "crosshair" : "default",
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
                  <ReactRoom
                    key={room.id}
                    room={room}
                    index={index}
                    selected={selectedId === room.id}
                    onSelect={() => setSelectedId(room.id)}
                    onMove={(x, y) =>
                      updateRoom(room.id, { x, y })
                    }
                  />
                ))}

                {drawing && (
                  <Rect
                    {...drawing}
                    fill="rgba(65, 130, 180, 0.15)"
                    stroke="#397ca8"
                    dash={[5, 4]}
                    strokeWidth={2}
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
                    width: Math.max(20, Number(e.target.value)),
                  })
                }
              />

              <label>高さ</label>
              <input
                type="number"
                value={Math.round(selectedRoom.height)}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, {
                    height: Math.max(20, Number(e.target.value)),
                  })
                }
              />

              <button className="delete-button" onClick={deleteSelected}>
                部屋を削除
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
      </footer>
    </div>
  );
}

function ReactRoom({
  room,
  index,
  selected,
  onSelect,
  onMove,
}: {
  room: Room;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
}) {
  return (
    <>
      <Rect
        x={room.x}
        y={room.y}
        width={room.width}
        height={room.height}
        fill="#ffffff"
        stroke={selected ? "#277db5" : "#333333"}
        strokeWidth={selected ? 3 : 2}
        draggable
        onClick={onSelect}
        onTap={onSelect}
        onDragStart={onSelect}
        onDragEnd={(e) => onMove(e.target.x(), e.target.y())}
      />
      <Text
        x={room.x}
        y={room.y + 12}
        width={room.width}
        text={`${String(index + 1).padStart(2, "0")}\n${room.name}`}
        fontSize={16}
        align="center"
        fill="#333333"
        listening={false}
      />
    </>
  );
}
