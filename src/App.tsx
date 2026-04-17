import { useMemo, useState } from 'react';
import { DrawBoard } from './DrawBoard';

type Tool = 'pen' | 'eraser';

export function App() {
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#111827');
  const [size, setSize] = useState(6);
  const [bg, setBg] = useState<'transparent' | 'white'>('transparent');

  const effectiveColor = useMemo(() => {
    return tool === 'eraser' ? '#000000' : color;
  }, [tool, color]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand__title">电子黑板</div>
          <div className="brand__sub">画画并导出为图片（PNG）</div>
        </div>

        <div className="toolbar">
          <div className="group">
            <button
              className={tool === 'pen' ? 'btn btn--primary' : 'btn'}
              onClick={() => setTool('pen')}
              type="button"
            >
              画笔
            </button>
            <button
              className={tool === 'eraser' ? 'btn btn--primary' : 'btn'}
              onClick={() => setTool('eraser')}
              type="button"
            >
              橡皮擦
            </button>
          </div>

          <div className="group">
            <label className="field">
              <span className="field__label">颜色</span>
              <input
                aria-label="颜色"
                disabled={tool === 'eraser'}
                type="color"
                value={effectiveColor}
                onChange={(e) => setColor(e.target.value)}
              />
            </label>

            <label className="field field--wide">
              <span className="field__label">粗细</span>
              <input
                aria-label="粗细"
                type="range"
                min={1}
                max={60}
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
              />
              <span className="field__value">{size}px</span>
            </label>
          </div>

          <div className="group">
            <label className="field">
              <span className="field__label">导出背景</span>
              <select
                aria-label="导出背景"
                value={bg}
                onChange={(e) => setBg(e.target.value as 'transparent' | 'white')}
              >
                <option value="transparent">透明</option>
                <option value="white">白底</option>
              </select>
            </label>
          </div>
        </div>
      </header>

      <main className="content">
        <DrawBoard tool={tool} color={color} size={size} exportBackground={bg} />
      </main>
    </div>
  );
}
