/** Every icon the app can show. Drawn in components/Icon.tsx, named here so plain data can point at them. */
export type IconName =
  | 'today' | 'goals' | 'progress' | 'settings'
  | 'check' | 'chevron' | 'back' | 'plus' | 'minus' | 'trash' | 'up' | 'down' | 'close' | 'timer' | 'edit' | 'info' | 'play' | 'pause' | 'flip'
  // your day
  | 'sunrise' | 'sun' | 'dumbbell' | 'moon' | 'shoe' | 'water' | 'stretch'
  // achievements
  | 'flame' | 'medal' | 'trophy' | 'star' | 'sprout' | 'tree' | 'mountain' | 'bolt' | 'sparkle' | 'levelup' | 'target' | 'lock' | 'toolbox'
  // skills
  | 'pull' | 'push' | 'legs' | 'core'
  // food
  | 'protein' | 'grains' | 'veg' | 'fruit' | 'dairy' | 'sweets' | 'fried' | 'drink'
  // equipment
  | 'mat' | 'table' | 'chair' | 'box' | 'bench' | 'door' | 'band' | 'kettlebell' | 'barbell' | 'bar' | 'rings' | 'pulldown' | 'cable' | 'machine'
  // settings pages
  | 'list' | 'compass' | 'palette' | 'person' | 'people' | 'shield' | 'phone'
  // how it felt, and what to do next
  | 'easy' | 'right' | 'hard' | 'hurt' | 'feather';
