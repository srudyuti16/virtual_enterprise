import React from 'react';
import { getAgentStatusMeta } from '../../utils/status';

interface AvatarProps {
  name: string;
  src?: string | null;
  status?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  xs: 'w-6 h-6 text-[10px] rounded-lg',
  sm: 'w-8 h-8 text-xs rounded-xl',
  md: 'w-10 h-10 text-xs rounded-xl',
  lg: 'w-12 h-12 text-sm rounded-2xl',
  xl: 'w-14 h-14 text-base rounded-2xl',
};

const dotSizeMap = {
  xs: 'w-2 h-2',
  sm: 'w-2.5 h-2.5',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
  xl: 'w-3.5 h-3.5',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'AI';
}

const colorPalette = [
  'bg-indigo-50 text-indigo-700 border-indigo-200',
  'bg-violet-50 text-violet-700 border-violet-200',
  'bg-blue-50 text-blue-700 border-blue-200',
  'bg-emerald-50 text-emerald-700 border-emerald-200',
  'bg-amber-50 text-amber-700 border-amber-200',
];

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  status,
  size = 'md',
  className = '',
}) => {
  const hash = name.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
  const tint = colorPalette[hash % colorPalette.length];
  const statusMeta = status ? getAgentStatusMeta(status) : null;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src ? (
        <img
          src={src}
          alt={name}
          className={`${sizeMap[size]} object-cover bg-slate-100 border border-slate-200`}
        />
      ) : (
        <div
          className={`${sizeMap[size]} ${tint} border font-bold flex items-center justify-center tracking-tight select-none`}
        >
          {getInitials(name)}
        </div>
      )}
      {statusMeta && (
        <span
          title={statusMeta.label}
          className={`absolute -bottom-0.5 -right-0.5 ${dotSizeMap[size]} ${statusMeta.dotColor} rounded-full ring-2 ring-white ${
            statusMeta.pulse ? 'animate-pulse' : ''
          }`}
        />
      )}
    </div>
  );
};
