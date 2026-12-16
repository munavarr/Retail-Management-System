export type ColorTokens = Readonly<{
  background: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  controlBorder: string;
  accent: string;
  onAccent: string;
}>;

export const colors = {
  light: {
    background: '#FFFFFF',
    surface: '#F5F5F5',
    textPrimary: '#111111',
    textSecondary: '#666666',
    border: '#E5E5E5',
    controlBorder: '#E5E5E5',
    accent: '#E30613',
    onAccent: '#FFFFFF',
  },
  dark: {
    background: '#101010',
    surface: '#1A1A1A',
    textPrimary: '#FAFAFA',
    textSecondary: '#A3A3A3',
    border: '#2A2A2A',
    controlBorder: '#2A2A2A',
    accent: '#FF4545',
    onAccent: '#101010',
  },
} as const satisfies Record<'light' | 'dark', ColorTokens>;
