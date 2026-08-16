import type { IconNode } from 'lucide'
import { AlertTriangle as AlertTriangleNode, BarChart3 as BarChart3Node, BookOpen as BookOpenNode, Brain as BrainNode, CalendarCheck as CalendarCheckNode, Check as CheckNode, ChevronRight as ChevronRightNode, CircleHelp as CircleHelpNode, Clock3 as Clock3Node, Download as DownloadNode, ExternalLink as ExternalLinkNode, FileArchive as FileArchiveNode, FilePlus2 as FilePlus2Node, FileText as FileTextNode, Flame as FlameNode, FolderOpen as FolderOpenNode, Image as ImageNode, LayoutDashboard as LayoutDashboardNode, Menu as MenuNode, Plus as PlusNode, RotateCcw as RotateCcwNode, Search as SearchNode, Settings as SettingsNode, Star as StarNode, Target as TargetNode, Trash2 as Trash2Node, Upload as UploadNode, X as XNode, XCircle as XCircleNode } from 'lucide'
import { createElement, type SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number }

function makeIcon(node: IconNode, name: string) {
  const Icon = ({ size = 24, strokeWidth = 2, color = 'currentColor', ...props }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {node.map(([tag, attrs], index) => createElement(tag, { ...attrs, key: `${name}-${index}` }))}
    </svg>
  )
  Icon.displayName = name
  return Icon
}

export const BarChart3 = makeIcon(BarChart3Node, 'BarChart3')
export const AlertTriangle = makeIcon(AlertTriangleNode, 'AlertTriangle')
export const BookOpen = makeIcon(BookOpenNode, 'BookOpen')
export const Brain = makeIcon(BrainNode, 'Brain')
export const CalendarCheck = makeIcon(CalendarCheckNode, 'CalendarCheck')
export const Check = makeIcon(CheckNode, 'Check')
export const ChevronRight = makeIcon(ChevronRightNode, 'ChevronRight')
export const CircleHelp = makeIcon(CircleHelpNode, 'CircleHelp')
export const Clock3 = makeIcon(Clock3Node, 'Clock3')
export const Download = makeIcon(DownloadNode, 'Download')
export const ExternalLink = makeIcon(ExternalLinkNode, 'ExternalLink')
export const FileArchive = makeIcon(FileArchiveNode, 'FileArchive')
export const FilePlus2 = makeIcon(FilePlus2Node, 'FilePlus2')
export const FileText = makeIcon(FileTextNode, 'FileText')
export const Flame = makeIcon(FlameNode, 'Flame')
export const FolderOpen = makeIcon(FolderOpenNode, 'FolderOpen')
export const Image = makeIcon(ImageNode, 'Image')
export const LayoutDashboard = makeIcon(LayoutDashboardNode, 'LayoutDashboard')
export const Menu = makeIcon(MenuNode, 'Menu')
export const Plus = makeIcon(PlusNode, 'Plus')
export const RotateCcw = makeIcon(RotateCcwNode, 'RotateCcw')
export const Search = makeIcon(SearchNode, 'Search')
export const Settings = makeIcon(SettingsNode, 'Settings')
export const Star = makeIcon(StarNode, 'Star')
export const Target = makeIcon(TargetNode, 'Target')
export const Trash2 = makeIcon(Trash2Node, 'Trash2')
export const Upload = makeIcon(UploadNode, 'Upload')
export const X = makeIcon(XNode, 'X')
export const XCircle = makeIcon(XCircleNode, 'XCircle')
