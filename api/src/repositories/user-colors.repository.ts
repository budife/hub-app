import { eq, and } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { userColors } from '../db/schema/user-colors';

// Predefined color pool - distinct, visually different colors
export const COLOR_POOL = [
  '#c9184a', // red (accent)
  '#e91e63', // pink
  '#9c27b0', // purple
  '#673ab7', // deep purple
  '#3f51b5', // indigo
  '#2196f3', // blue
  '#03a9f4', // light blue
  '#00bcd4', // cyan
  '#009688', // teal
  '#4caf50', // green
  '#8bc34a', // light green
  '#cddc39', // lime
  '#ffeb3b', // yellow
  '#ffc107', // amber
  '#ff9800', // orange
  '#ff5722', // deep orange
  '#795548', // brown
  '#607d8b', // blue grey
  '#00796b', // dark teal
  '#5d4037', // dark brown
  '#311b92', // dark purple
  '#1a237e', // dark indigo
  '#01579b', // dark blue
  '#006064', // dark cyan
  '#1b5e20', // dark green
  '#827717', // dark lime
  '#f57f17', // dark amber
  '#e65100', // dark orange
  '#3e2723', // very dark brown
  '#263238', // very dark blue grey
];

const COLORS_PER_USER = 8;

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export async function getUserColors(userId: string): Promise<string[]> {
  const rows = await db
    .select({ color: userColors.color })
    .from(userColors)
    .where(eq(userColors.userId, userId));
  return rows.map((r) => r.color);
}

export async function assignColorsToUser(userId: string): Promise<string[]> {
  // Get colors already assigned to this user
  const existing = await getUserColors(userId);
  if (existing.length > 0) return existing;

  // Get all colors currently in use by other users
  const allUsed = await db.select({ color: userColors.color }).from(userColors);
  const usedColors = new Set(allUsed.map((r) => r.color));

  // Find available colors (not used by anyone)
  const available = COLOR_POOL.filter((c) => !usedColors.has(c));

  // Assign COLORS_PER_USER colors (or all available if fewer)
  const assigned = shuffleArray(available).slice(0, COLORS_PER_USER);

  // Insert assigned colors
  if (assigned.length > 0) {
    await db.insert(userColors).values(
      assigned.map((color) => ({ userId, color }))
    );
  }

  return assigned;
}

export async function addColorToUser(userId: string, color: string): Promise<boolean> {
  // Check if color is in the pool
  if (!COLOR_POOL.includes(color)) return false;

  // Check if color is already used by another user
  const existing = await db
    .select()
    .from(userColors)
    .where(eq(userColors.color, color))
    .limit(1);

  if (existing.length > 0 && existing[0].userId !== userId) {
    return false; // Color owned by another user
  }

  // Check if user already has this color
  const userHas = await db
    .select()
    .from(userColors)
    .where(and(eq(userColors.userId, userId), eq(userColors.color, color)))
    .limit(1);

  if (userHas.length > 0) return true; // Already has it

  // Assign color to user
  await db.insert(userColors).values({ userId, color });
  return true;
}

export async function validateUserColor(userId: string, color: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(userColors)
    .where(and(eq(userColors.userId, userId), eq(userColors.color, color)))
    .limit(1);
  return rows.length > 0;
}

export default { getUserColors, assignColorsToUser, addColorToUser, validateUserColor, COLOR_POOL };