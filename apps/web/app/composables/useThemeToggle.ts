/**
 * Cambia entre modo claro y oscuro en un único frame de pintado,
 * desactivando temporalmente las transiciones CSS para evitar
 * desincronización o destellos entre body, tarjetas y botones.
 */
export function useThemeToggle() {
  const colorMode = useColorMode();

  function toggleTheme() {
    if (import.meta.client) {
      const root = document.documentElement;
      root.classList.add('theme-switching');
      colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark';
      // Forzar reflow síncrono para que todos los tokens CSS cambien juntos en el mismo frame
      void root.offsetHeight;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.remove('theme-switching');
        });
      });
    } else {
      colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark';
    }
  }

  return { colorMode, toggleTheme };
}
