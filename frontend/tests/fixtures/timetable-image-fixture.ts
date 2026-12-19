export function timetableImage({
  dark = false,
  labels = true,
  blocks = [] as { day: number; from: number; to: number; color: number[] }[],
} = {}) {
  // 시간 열 40px·요일 열 150px×5·머리글 40px·1시간 100px(9시~21시) 합성 캡처
  const width = 40 + 150 * 5,
    height = 40 + 100 * 12,
    data = new Uint8ClampedArray(width * height * 4);
  const bg = dark ? 18 : 255,
    line = dark ? 48 : 232;
  const paint = (x: number, y: number, c: number[]) => {
    const i = (y * width + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) paint(x, y, [bg, bg, bg]);
  for (let d = 0; d <= 5; d++)
    for (let y = 0; y < height; y++)
      paint(Math.min(width - 1, 40 + 150 * d), y, [line, line, line]);
  for (let h = 0; h < 12; h++)
    for (let x = 0; x < width; x++) paint(x, 40 + 100 * h, [line, line, line]);
  // 요일 머리글 글자 자리. 없으면 스크롤해 첫 줄 위에 빈 줄 일부만 보이는 캡처가 된다.
  if (labels)
    for (let d = 0; d < 5; d++)
      for (let y = 12; y < 28; y++)
        for (let x = 40 + 150 * d + 65; x < 40 + 150 * d + 85; x++)
          paint(x, y, dark ? [230, 230, 230] : [60, 60, 60]);
  for (const b of blocks) {
    const top = 40 + Math.round((b.from - 9) * 100),
      bottom = 40 + Math.round((b.to - 9) * 100);
    for (let y = top; y < bottom; y++)
      for (let x = 40 + 150 * (b.day - 1) + 2; x < 40 + 150 * b.day - 1; x++)
        paint(x, y, (x + y) % 9 === 0 ? [255, 255, 255] : b.color);
  }
  return { width, height, data };
}
