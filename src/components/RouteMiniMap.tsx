import React, { useMemo } from 'react';
import { REPORT_META } from '../data/routes';
import { RoadReport, RouteOption } from '../types';

interface RouteMiniMapProps {
  route: RouteOption;
  progress: number;
  reports: RoadReport[];
  isDark: boolean;
  compact?: boolean;
  className?: string;
}

export const RouteMiniMap: React.FC<RouteMiniMapProps> = ({
  route,
  progress,
  reports,
  isDark,
  compact = false,
  className = '',
}) => {
  const width = compact ? 220 : 420;
  const height = compact ? 150 : 250;
  const pad = compact ? 24 : 38;

  const { points, driverPt, activeReports } = useMemo(() => {
    const lats = route.waypoints.map((w) => w.lat);
    const lngs = route.waypoints.map((w) => w.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const latSpan = Math.max(0.01, maxLat - minLat);
    const lngSpan = Math.max(0.01, maxLng - minLng);

    const project = (lat: number, lng: number) => ({
      x: pad + ((lng - minLng) / lngSpan) * (width - pad * 2),
      y: height - pad - ((lat - minLat) / latSpan) * (height - pad * 2),
    });

    const pts = route.waypoints.map((wp) => ({
      ...project(wp.lat, wp.lng),
      wp,
    }));

    const clamped = Math.max(0, Math.min(1, progress));
    const totalSeg = Math.max(1, pts.length - 1);
    const scaled = clamped * totalSeg;
    const idx = Math.min(totalSeg - 1, Math.floor(scaled));
    const frac = clamped >= 1 ? 1 : scaled - idx;
    const p1 = pts[idx];
    const p2 = pts[Math.min(pts.length - 1, idx + 1)];
    const dPt = {
      x: p1.x + (p2.x - p1.x) * frac,
      y: p1.y + (p2.y - p1.y) * frac,
    };

    const reps = reports
      .filter((r) => r.routeId === route.id)
      .map((r) => {
        const s = Math.max(0, Math.min(1, r.progress)) * totalSeg;
        const i = Math.min(totalSeg - 1, Math.floor(s));
        const f = r.progress >= 1 ? 1 : s - i;
        const a = pts[i];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        return {
          report: r,
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
        };
      });

    return { points: pts, driverPt: dPt, activeReports: reps };
  }, [route, progress, reports, width, height, pad]);

  const polylineStr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const trafficColor = (traffic: 'clear' | 'moderate' | 'heavy') => {
    if (traffic === 'heavy') return '#f43f5e';
    if (traffic === 'moderate') return '#f59e0b';
    return '#38bdf8';
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${
        isDark
          ? 'border-slate-700/70 bg-[#0b1528]'
          : 'border-slate-200 bg-sky-50'
      } ${className}`}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full block"
        role="img"
        aria-label={`מפת מסלול ${route.name}`}
      >
        {/* Subtle map grid */}
        <defs>
          <pattern
            id={`grid-${compact ? 'c' : 'f'}`}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke={isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)'}
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={`url(#grid-${compact ? 'c' : 'f'})`} />

        {/* Mediterranean coastline hint on the west side */}
        <path
          d={`M 0 0 L ${pad * 1.15} 0 Q ${pad * 1.7} ${height * 0.48} ${pad * 0.9} ${height} L 0 ${height} Z`}
          fill={isDark ? 'rgba(14,165,233,0.12)' : 'rgba(14,165,233,0.18)'}
        />

        {/* Glow underlay */}
        <polyline
          points={polylineStr}
          fill="none"
          stroke="rgba(56,189,248,0.28)"
          strokeWidth={compact ? 9 : 13}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Traffic-colored route segments */}
        {points.slice(0, -1).map((p, idx) => {
          const next = points[idx + 1];
          return (
            <line
              key={idx}
              x1={p.x}
              y1={p.y}
              x2={next.x}
              y2={next.y}
              stroke={trafficColor(p.wp.traffic)}
              strokeWidth={compact ? 4 : 5.5}
              strokeLinecap="round"
            />
          );
        })}

        {/* Origin pin */}
        <circle
          cx={points[0].x}
          cy={points[0].y}
          r={compact ? 4.5 : 6}
          fill="#10b981"
          stroke="#ffffff"
          strokeWidth="2"
        />

        {/* Destination pin */}
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r={compact ? 5.5 : 7}
          fill="#f43f5e"
          stroke="#ffffff"
          strokeWidth="2"
        />

        {/* Community report dots */}
        {activeReports.map(({ report, x, y }) => {
          const meta = REPORT_META[report.type];
          return (
            <g key={report.id}>
              <circle
                cx={x}
                cy={y}
                r={compact ? 6 : 9}
                fill={meta.color}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              {!compact && (
                <text
                  x={x}
                  y={y + 3.5}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#ffffff"
                >
                  {meta.emoji}
                </text>
              )}
            </g>
          );
        })}

        {/* Live driver marker */}
        <g transform={`translate(${driverPt.x}, ${driverPt.y})`}>
          <circle r={compact ? 11 : 14} fill="rgba(56,189,248,0.28)" />
          <circle
            r={compact ? 6 : 7.5}
            fill="#0ea5e9"
            stroke="#ffffff"
            strokeWidth="2.5"
          />
        </g>

        {/* City labels on larger map */}
        {!compact && (
          <>
            <text
              x={points[0].x}
              y={points[0].y + 18}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={isDark ? '#cbd5e1' : '#0f172a'}
            >
              {route.waypoints[0].city}
            </text>
            <text
              x={points[points.length - 1].x}
              y={points[points.length - 1].y - 12}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={isDark ? '#f8fafc' : '#0f172a'}
            >
              {route.waypoints[route.waypoints.length - 1].city}
            </text>
          </>
        )}
      </svg>

      {!compact && (
        <div
          className={`absolute bottom-2.5 right-2.5 flex items-center gap-3 rounded-full px-3 py-1 text-[10px] font-semibold ${
            isDark ? 'bg-slate-900/80 text-slate-300' : 'bg-white/90 text-slate-700'
          }`}
        >
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            פתוח
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            עומס קל
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            פקק
          </span>
        </div>
      )}
    </div>
  );
};
