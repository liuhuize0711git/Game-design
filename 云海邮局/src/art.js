const Art = (() => {
  const paths = {
    book: '<path d="M3 4Q8 3 12 6Q16 3 21 4V19Q16 18 12 21Q8 18 3 19ZM12 6V21"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.5 6.5M17.5 17.5L19 19M5 19L6.5 17.5M17.5 6.5L19 5"/>',
    edit: '<path d="M15 5L19 9M3 21L8 20L21 7Q22 6 21 5L19 3Q18 2 17 3L4 16ZM4 16L8 20M14 21H21"/>',
    sound: '<path d="M2 9H6L11 4V20L6 15H2ZM15 8Q19 12 15 16M18 5Q25 12 18 19"/>',
    mute: '<path d="M2 9H6L11 4V20L6 15H2ZM16 9L22 15M22 9L16 15"/>',
    help: '<path d="M7 8C7 1 18 1 17 8C16.5 12 12 11 12 15" stroke-width="3"/><circle cx="12" cy="20" r="1.6" fill="currentColor" stroke="none"/>',
    undo: '<path d="M9 5L3 11L9 17M4 11H14Q21 11 21 19" stroke-width="2.6"/>',
    reset: '<path d="M3 10A9 9 0 1 1 5 18M3 4V10H9" stroke-width="2.4"/>',
    bulb: '<path d="M9 17C9 14 5 13 5 9A7 7 0 1 1 19 9C19 13 15 14 15 17ZM10 21H14M12 17V12"/>',
    plane: '<path d="M2 10L22 2L14 22L10 14ZM10 14L22 2" fill="#fff7de" stroke-width="2"/>',
    bolt: '<path fill="#ffcd46" stroke="#613316" d="M14 1L3 14H10L9 23L21 9H14Z" stroke-width="1.5"/><path stroke="#fff7b2" d="M13 5L8 11" stroke-width="1.5"/>',
    star: '<path fill="currentColor" stroke-width="1.6" stroke="var(--ink,#90491a)" d="M12 1L15.5 8L23 9L17.5 14.5L19 22L12 18.4L5 22L6.5 14.5L1 9L8.5 8Z"/>',
    x: '<path d="M5 5L19 19M19 5L5 19"/>',
    next: '<path d="M5 12H20M13 5L20 12L13 19"/>',
    tick: '<path d="M4 13L9 18L20 6" stroke-width="3"/>',
    download: '<path d="M12 2V15M6 10L12 16L18 10M3 16V21H21V16"/>',
    flag: '<path d="M5 22V4" stroke-width="2.5"/><path d="M5 4Q9 1 14 4T23 4V15Q19 18 14 15T5 15Z" fill="#fa6442" stroke-width="1.5"/><path d="M8 8L10 8M13 9L15 9M18 10L20 10" stroke="white"/>',
    skip: '<path d="M4 5L15 12L4 19ZM19 5V19" fill="currentColor"/>',
    map: '<path d="M2 6L9 3L15 6L22 3V18L15 21L9 18L2 21ZM9 3V18M15 6V21"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16H3V3H16V4"/>',
  };
  const icon = (name) =>
    '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">' +
    paths[name] +
    '</svg>';
  const stars = (n) =>
    '<span class="stars">' +
    [1, 2, 3]
      .map((i) => '<span class="' + (n >= i ? 'lit' : '') + '">' + icon('star') + '</span>')
      .join('') +
    '</span>';
  const tile = (id) => 'background-position:' + (id % 3) * 50 + '% ' + Math.floor(id / 3) * 50 + '%';
  return { icon, stars, tile };
})();
