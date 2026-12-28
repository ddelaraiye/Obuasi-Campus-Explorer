import {
  Building2,
  BookOpen,
  Briefcase,
  Compass,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Home,
  Navigation,
  Presentation,
  Trees,
  Utensils,
} from 'lucide-react';
import { CampusCategory } from '../types/atlas';

interface CategoryIconProps {
  category: CampusCategory;
  className?: string;
  strokeWidth?: number;
}

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
  strokeWidth = 1.9,
}: CategoryIconProps) {
  switch (category) {
    case 'academic':
      return <GraduationCap className={className} strokeWidth={strokeWidth} />;
    case 'administration':
      return <Briefcase className={className} strokeWidth={strokeWidth} />;
    case 'laboratory':
      return <FlaskConical className={className} strokeWidth={strokeWidth} />;
    case 'lecture_hall':
      return <Presentation className={className} strokeWidth={strokeWidth} />;
    case 'library':
      return <BookOpen className={className} strokeWidth={strokeWidth} />;
    case 'accommodation':
      return <Home className={className} strokeWidth={strokeWidth} />;
    case 'dining':
      return <Utensils className={className} strokeWidth={strokeWidth} />;
    case 'health':
      return <HeartPulse className={className} strokeWidth={strokeWidth} />;
    case 'sports':
      return <Trees className={className} strokeWidth={strokeWidth} />;
    case 'transport':
      return <Navigation className={className} strokeWidth={strokeWidth} />;
    case 'landmark':
      return <Compass className={className} strokeWidth={strokeWidth} />;
    default:
      return <Building2 className={className} strokeWidth={strokeWidth} />;
  }
}

export function getCategoryGlyphSvg(category: CampusCategory): string {
  // Simple clean single-stroke SVG glyphs used inside AdvancedMarkerElement clusters/pins
  const icons: Record<CampusCategory, string> = {
    academic:
      '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    administration:
      '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    laboratory:
      '<path d="M10 2v7.31L4.7 19.5A2 2 0 0 0 6.5 22h11a2 2 0 0 0 1.8-2.5L14 9.31V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
    lecture_hall:
      '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>',
    library:
      '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    accommodation:
      '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    dining:
      '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    health:
      '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M12 8v5"/><path d="M9.5 10.5h5"/>',
    sports:
      '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
    transport:
      '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
    landmark:
      '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  };
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${icons[category] ?? icons.landmark}</svg>`;
}
