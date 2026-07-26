'use client';

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useChartColors } from './useChartColors';
export function LineSeriesChart({
  data,
  color = 'amber',
  height = 220
}) {
  const c = useChartColors();
  const stroke = color === 'amber' ? c.amber : c.teal;
  const gradId = `grad-${color}`;
  return <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{
      top: 6,
      right: 8,
      left: 0,
      bottom: 0
    }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={c.border} strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="date" tickFormatter={d => d.slice(5)} stroke={c.border} tick={{
        fill: c.muted,
        fontSize: 11
      }} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis stroke={c.border} tick={{
        fill: c.muted,
        fontSize: 11
      }} tickLine={false} axisLine={false} width={40} />
        <Tooltip contentStyle={{
        background: c.surface,
        border: `1px solid ${c.border}`,
        borderRadius: 8,
        fontSize: 12,
        color: c.ink
      }} labelStyle={{
        color: c.muted,
        marginBottom: 4
      }} cursor={{
        stroke: c.border
      }} />
        <Area type="monotone" dataKey="count" stroke={stroke} strokeWidth={2} fill={`url(#${gradId})`} />
      </AreaChart>
    </ResponsiveContainer>;
}