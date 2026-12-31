/** Touch settings a player can change. */
export interface TouchSettings {
  /** Speed of turning the view, and how small a push of the stick gives full speed. 1 is normal. */
  look: number;
  stick: number;
  haptics: boolean;
  lefty: boolean;
  size: number;
  opacity: number;
  /** Shows + and - for beam depth during Dose Vision. */
  depth: boolean;
}
export const TOUCH: TouchSettings = { look: 1, stick: 1, haptics: true, lefty: false, size: 1, opacity: 0.85, depth: false };
