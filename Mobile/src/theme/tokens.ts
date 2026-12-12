import { StyleSheet, useColorScheme } from 'react-native';
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 16, lg: 24 };
export const target = 48;
export const elevation = { boxShadow: '0 4px 18px rgba(0,0,0,0.14)' };
export const type = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  body: { fontSize: 16, lineHeight: 22 },
  strong: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  small: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
});
export const palettes = {
  light: {
    paper: '#ffffff',
    ground: '#f3f4f4',
    ink: '#17191a',
    quiet: '#53585b',
    hair: '#ced1d3',
    alert: '#884108',
    lines: {
      Central: '#a13f30',
      Western: '#745096',
      Harbour: '#267052',
      'Trans-Harbour': '#855e15',
      Metro: '#2b629b',
    },
  },
  dark: {
    paper: '#1e2021',
    ground: '#121314',
    ink: '#f6f7f7',
    quiet: '#b7bdc1',
    hair: '#474c4e',
    alert: '#f5bc79',
    lines: {
      Central: '#ed9282',
      Western: '#c0a3e5',
      Harbour: '#78c4a9',
      'Trans-Harbour': '#e2bc70',
      Metro: '#87b8ef',
    },
  },
};
export function useColors() {
  return palettes[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
