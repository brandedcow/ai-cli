export function contextCommand(
  isLoading: boolean,
  openContextMenu: () => void,
): void {
  if (!isLoading) openContextMenu();
}
