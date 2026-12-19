import { useEffect, useRef } from "react";
import type { Metrics } from "../../shared/android";
import { time, usage } from "../format";

const series = [
  { color: "--metric-cpu", value: (sample: Metrics) => sample.cpu },
  { color: "--metric-ram", value: (sample: Metrics) => usage(sample.ram) },
];

function drawSeries(
  ctx: CanvasRenderingContext2D,
  points: ([number, number] | null)[],
  color: string,
  bottom: number,
) {
  const gradient = ctx.createLinearGradient(0, 0, 0, bottom);
  gradient.addColorStop(0, `${color}55`);
  gradient.addColorStop(1, `${color}05`);
  let run: [number, number][] = [];
  for (const point of [...points, null]) {
    if (point) {
      run.push(point);
      continue;
    }
    if (!run.length) continue;
    const [firstX, firstY] = run[0];
    const [lastX] = run[run.length - 1];
    ctx.beginPath();
    if (run.length === 1) {
      ctx.arc(firstX, firstY, 3, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.moveTo(firstX, bottom);
      for (const [x, y] of run) ctx.lineTo(x, y);
      ctx.lineTo(lastX, bottom);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(firstX, firstY);
      for (const [x, y] of run.slice(1)) ctx.lineTo(x, y);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    run = [];
  }
}

export function PerformanceChart({
  samples,
  minutes,
  compact = false,
}: {
  samples: Metrics[];
  minutes: number;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const scale = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const style = getComputedStyle(canvas);
      const end = (samples.at(-1)?.timestamp ?? Date.now()) + 500;
      const range = minutes * 60_000;
      const start = end - range;
      const left = compact ? 1 : 44;
      const right = width - (compact ? 1 : 22);
      const top = compact ? 2 : 12;
      const bottom = height - (compact ? 1 : 30);
      const x = (stamp: number) =>
        left + ((stamp - start) / range) * (right - left);
      const y = (value: number) => bottom - (value / 100) * (bottom - top);

      if (!compact) {
        ctx.font = "12px Segoe UI, sans-serif";
        ctx.fillStyle = style.getPropertyValue("--muted");
        ctx.strokeStyle = style.getPropertyValue("--chart-grid");
        ctx.textAlign = "right";
        for (let value = 0; value <= 100; value += 20) {
          ctx.setLineDash(value ? [3, 4] : []);
          ctx.beginPath();
          ctx.moveTo(left, y(value));
          ctx.lineTo(right, y(value));
          ctx.stroke();
          ctx.fillText(`${value}%`, left - 9, y(value) + 4);
        }
        ctx.textAlign = "center";
        const ticks = width < 400 ? 3 : 5;
        for (let index = 0; index <= ticks; index++) {
          const stamp = start + (range * index) / ticks;
          ctx.fillText(time(stamp), x(stamp), bottom + 20);
        }
      }

      ctx.setLineDash([]);
      for (const line of compact ? series.slice(0, 1) : series) {
        const points = samples
          .filter((sample) => sample.timestamp >= start)
          .map((sample): [number, number] | null => {
            const value = line.value(sample);
            return value === null
              ? null
              : [x(sample.timestamp), y(Math.max(0, Math.min(100, value)))];
          });
        drawSeries(
          ctx,
          points,
          style.getPropertyValue(line.color).trim(),
          bottom,
        );
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const scheme = new MutationObserver(draw);
    scheme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-mantine-color-scheme"],
    });
    draw();
    return () => {
      observer.disconnect();
      scheme.disconnect();
    };
  }, [samples, minutes, compact]);

  return (
    <canvas
      ref={canvasRef}
      className={compact ? "sparkline" : "performance-chart"}
      aria-hidden={compact || undefined}
      role={compact ? undefined : "img"}
      aria-label={
        compact ? undefined : "Gráfico do uso de CPU e RAM em porcentagem"
      }
    />
  );
}
