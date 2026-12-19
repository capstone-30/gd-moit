use std::cell::RefCell;
use std::ops::Range;

const LINE: u8 = 1;
const COLOR: u8 = 2;

enum Failure {
    Background = 1,
    Columns,
    Grid,
    Start,
    Blocks,
}

#[derive(Default)]
struct Buffers {
    pixels: Vec<u8>,
    slots: Vec<f64>,
    busy: Vec<u8>,
}

thread_local! {
    static BUFFERS: RefCell<Buffers> = RefCell::new(Buffers::default());
}

// JS writes RGBA bytes and triples of (slot, start minute, end minute).
// Each output byte marks a busy input slot. The pointers are valid until the
// next prepare call, but JS must refresh its views if Wasm memory grows.
#[unsafe(no_mangle)]
extern "C" fn prepare(pixel_count: usize, slot_count: usize) -> *mut u8 {
    BUFFERS.with_borrow_mut(|buffers| {
        buffers.pixels.resize(pixel_count, 0);
        buffers.slots.resize(slot_count * 3, 0.0);
        buffers.busy.resize(slot_count, 0);
        buffers.pixels.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
extern "C" fn slot_input() -> *mut f64 {
    BUFFERS.with_borrow_mut(|buffers| buffers.slots.as_mut_ptr())
}

#[unsafe(no_mangle)]
extern "C" fn busy_output() -> *const u8 {
    BUFFERS.with_borrow(|buffers| buffers.busy.as_ptr())
}

#[unsafe(no_mangle)]
extern "C" fn analyze(width: usize, height: usize, period_grid: bool) -> i32 {
    BUFFERS.with_borrow_mut(|buffers| {
        match analyze_timetable(buffers, width, height, period_grid) {
            Ok(blocks) => blocks as i32,
            Err(reason) => -(reason as i32),
        }
    })
}

fn chroma(rgb: &[u8]) -> u8 {
    let (r, g, b) = (rgb[0], rgb[1], rgb[2]);
    r.max(g).max(b) - r.min(g).min(b)
}

fn luminance(rgb: &[u8]) -> f64 {
    f64::from(u32::from(rgb[0]) * 299 + u32::from(rgb[1]) * 587 + u32::from(rgb[2]) * 114) / 1000.0
}

fn background(pixels: &[u8], width: usize) -> Result<f64, Failure> {
    let mut counts = [0; 32];
    let mut sums = [0.0; 32];
    let mut sampled = 0;
    for row in pixels.chunks_exact(width * 4).step_by(3) {
        for rgb in row.as_chunks::<4>().0.iter().step_by(3) {
            sampled += 1;
            if chroma(rgb) < 16 {
                let light = luminance(rgb);
                let bucket = (light / 8.0) as usize;
                counts[bucket] += 1;
                sums[bucket] += light;
            }
        }
    }
    let peak = (0..32)
        .rev()
        .max_by_key(|&bucket| counts[bucket])
        .expect("32 buckets");
    if f64::from(counts[peak]) / f64::from(sampled) < 0.25 {
        return Err(Failure::Background);
    }
    Ok(sums[peak] / f64::from(counts[peak]))
}

fn classify(rgb: &[u8], background: f64) -> u8 {
    let color = chroma(rgb);
    if color >= 10 {
        return COLOR;
    }
    if color < 6 && (3.0..=70.0).contains(&(luminance(rgb) - background).abs()) {
        return LINE;
    }
    0
}

fn table_rows(flags: &[u8], width: usize, height: usize) -> Range<usize> {
    let mut longest = 0..0;
    let max_gap = 3.0_f64.max(height as f64 * 0.01);
    for x in 0..width {
        let mut start = None;
        let mut end = 0;
        let mut alive = 0;
        let mut close = |top: Option<usize>, bottom| {
            if let Some(top) = top
                && bottom - top > longest.len()
            {
                longest = top..bottom;
            }
        };
        for y in 0..height {
            let flag = flags[y * width + x];
            if flag == 0 {
                continue;
            }
            if start.is_some() && (y - alive) as f64 > max_gap {
                close(start.take(), end);
            }
            alive = y;
            if flag == LINE {
                start.get_or_insert(y);
                end = y + 1;
            }
        }
        close(start, end);
    }
    if (longest.len() as f64) < height as f64 * 0.3 {
        return 0..height;
    }
    longest
}

fn groups(indices: &[f64], gap: f64) -> Vec<f64> {
    let Some((&first, rest)) = indices.split_first() else {
        return Vec::new();
    };
    let (mut start, mut last) = (first, first);
    let mut centers = Vec::new();
    for &index in rest {
        if index - last > gap {
            centers.push((start + last) / 2.0);
            start = index;
        }
        last = index;
    }
    centers.push((start + last) / 2.0);
    centers
}

fn median(values: &mut [f64]) -> f64 {
    values.sort_unstable_by(f64::total_cmp);
    values[values.len() / 2]
}

fn grid_line(lines: usize, colors: usize, span: isize) -> bool {
    let lines = lines as f64;
    let span = span as f64;
    lines >= span * 0.3 || (lines >= span * 0.1 && lines >= (span - colors as f64) * 0.6)
}

fn columns(flags: &[u8], width: usize, rows: Range<usize>) -> Result<Vec<Range<usize>>, Failure> {
    let mut vertical = Vec::new();
    for x in 0..width {
        let (mut lines, mut colors) = (0, 0);
        for y in rows.clone() {
            let flag = flags[y * width + x];
            lines += usize::from(flag == LINE);
            colors += usize::from(flag == COLOR);
        }
        if grid_line(lines, colors, rows.len() as isize) {
            vertical.push(x as f64);
        }
    }
    let width = width as f64;
    let mut bounds = vec![0.0];
    bounds.extend(groups(&groups(&vertical, 2.0), width * 0.02));
    bounds.push(width);
    let separated: Vec<_> = std::iter::once(0.0)
        .chain(
            bounds
                .windows(2)
                .filter_map(|pair| (pair[1] - pair[0] > 3.0).then_some(pair[1])),
        )
        .collect();
    let spans: Vec<_> = separated
        .windows(2)
        .map(|pair| pair[0]..pair[1])
        .filter(|span| span.end - span.start >= width * 0.06)
        .collect();
    let widest = spans
        .iter()
        .map(|span| span.end - span.start)
        .fold(0.0, f64::max);
    let mut wide: Vec<_> = spans
        .into_iter()
        .filter(|span| span.end - span.start >= widest * 0.6)
        .collect();
    if wide.is_empty() {
        return Err(Failure::Columns);
    }
    let column_width = median(
        &mut wide
            .iter()
            .map(|span| span.end - span.start)
            .collect::<Vec<_>>(),
    );
    wide.retain(|span| (span.end - span.start - column_width).abs() <= column_width * 0.04);
    if !(5..=7).contains(&wide.len()) || wide.windows(2).any(|pair| pair[0].end != pair[1].start) {
        return Err(Failure::Columns);
    }
    Ok(wide
        .into_iter()
        .map(|span| (span.start.ceil() as usize + 4)..(span.end.floor() as usize - 4))
        .collect())
}

fn horizontal_lines(
    flags: &[u8],
    width: usize,
    height: usize,
    rows: Range<usize>,
    columns: &[Range<usize>],
    inner_width: isize,
) -> Vec<f64> {
    let mut candidates = Vec::new();
    for y in rows {
        let (mut lines, mut colors) = (0, 0);
        for column in columns {
            for x in column.clone() {
                let flag = flags[y * width + x];
                lines += usize::from(flag == LINE);
                colors += usize::from(flag == COLOR);
            }
        }
        if grid_line(lines, colors, inner_width) {
            candidates.push((y, lines));
        }
    }
    let max_gap = 2.0_f64.max(height as f64 * 0.01);
    candidates
        .chunk_by(|a, b| (b.0 - a.0) as f64 <= max_gap)
        .map(|cluster| {
            let peak = cluster.iter().map(|&(_, count)| count).max().unwrap();
            let mut strongest = cluster
                .iter()
                .filter(|&&(_, count)| count as f64 >= peak as f64 * 0.95);
            let first = strongest.next().unwrap().0;
            let last = strongest.next_back().map_or(first, |&(y, _)| y);
            (first + last) as f64 / 2.0
        })
        .collect()
}

fn fit_grid(lines: &[f64], height: usize) -> Result<(f64, f64), Failure> {
    let mut gaps: Vec<_> = lines
        .windows(2)
        .map(|pair| pair[1] - pair[0])
        .filter(|&gap| gap >= height as f64 * 0.02)
        .collect();
    if gaps.len() < 3 {
        return Err(Failure::Grid);
    }
    let row = median(&mut gaps);
    let tolerance = row * 0.08;
    if gaps
        .iter()
        .filter(|&&gap| (gap - row).abs() <= tolerance)
        .count()
        < 3
    {
        return Err(Failure::Grid);
    }
    let first = lines
        .iter()
        .copied()
        .find(|&y| {
            lines
                .iter()
                .any(|&other| (other - y - row).abs() <= tolerance)
        })
        .ok_or(Failure::Grid)?;
    let matched: Vec<_> = lines
        .iter()
        .copied()
        .filter(|&y| y >= first)
        .filter_map(|y| {
            let k = ((y - first) / row).round();
            ((y - first - k * row).abs() <= tolerance).then_some((k, y))
        })
        .collect();
    if matched.len() < 4 {
        return Err(Failure::Grid);
    }
    let mk = matched.iter().map(|&(k, _)| k).sum::<f64>() / matched.len() as f64;
    let my = matched.iter().map(|&(_, y)| y).sum::<f64>() / matched.len() as f64;
    let slope = matched
        .iter()
        .map(|&(k, y)| (k - mk) * (y - my))
        .sum::<f64>()
        / matched
            .iter()
            .map(|&(k, _)| (k - mk) * (k - mk))
            .sum::<f64>();
    Ok((my - slope * mk, slope))
}

struct Block {
    day: usize,
    from: f64,
    to: f64,
}

fn collect_blocks(
    flags: &[u8],
    width: usize,
    rows: Range<usize>,
    columns: &[Range<usize>],
    origin: f64,
    slope: f64,
) -> Result<Vec<Block>, Failure> {
    let mut blocks = Vec::new();
    let mut busy_rows = 0;
    let base = rows.start.max(origin.round() as usize);
    let max_gap = 3.0_f64.max(slope * 0.04);
    for (index, column) in columns.iter().enumerate() {
        if column.is_empty() {
            continue;
        }
        let fill: Vec<_> = (base..rows.end)
            .map(|y| {
                let row = &flags[(y * width + column.start)..(y * width + column.end)];
                row.iter().filter(|&&flag| flag == COLOR).count() as f64 / column.len() as f64
            })
            .collect();
        let mut close = |start, end| {
            let length = end - start;
            if (length as f64) >= slope * 0.25 {
                let mean = fill[start..end].iter().sum::<f64>() / length as f64;
                if mean < 0.5 {
                    return Err(Failure::Blocks);
                }
                blocks.push(Block {
                    day: index + 1,
                    from: ((base + start) as f64 - origin) / slope,
                    to: ((base + end) as f64 - origin) / slope,
                });
                busy_rows += length;
            }
            Ok(())
        };
        let mut start = None;
        let mut end = 0;
        for (y, &fraction) in fill.iter().enumerate() {
            if fraction >= 0.25 {
                start.get_or_insert(y);
                end = y + 1;
            } else if start.is_some() && ((y + 1 - end) as f64) > max_gap {
                close(start.take().unwrap(), end)?;
            }
        }
        if let Some(start) = start {
            close(start, end)?;
        }
    }
    if blocks.is_empty()
        || (busy_rows as f64) > (rows.end as f64 - origin) * columns.len() as f64 * 0.85
    {
        return Err(Failure::Blocks);
    }
    Ok(blocks)
}

fn analyze_timetable(
    buffers: &mut Buffers,
    width: usize,
    height: usize,
    period_grid: bool,
) -> Result<usize, Failure> {
    if width < 50
        || height < 50
        || width.checked_mul(height).and_then(|n| n.checked_mul(4)) != Some(buffers.pixels.len())
    {
        return Err(Failure::Background);
    }
    let pixels = &buffers.pixels;
    let background = background(pixels, width)?;
    let flags: Vec<_> = pixels
        .as_chunks::<4>()
        .0
        .iter()
        .map(|rgb| classify(rgb, background))
        .collect();
    let rows = table_rows(&flags, width, height);
    let columns = columns(&flags, width, rows.clone())?;
    let inner_width = columns
        .iter()
        .map(|c| c.end as isize - c.start as isize)
        .sum();
    let lines = horizontal_lines(&flags, width, height, rows.clone(), &columns, inner_width);
    let (origin, slope) = fit_grid(&lines, height)?;

    // Without weekday labels above the first line, the capture has been scrolled.
    let mut header = lines
        .iter()
        .copied()
        .filter(|&y| y < origin - 2.0)
        .fold(rows.start as f64, f64::max)
        + 3.0;
    if origin - header >= slope * 0.1 {
        let mut text = 0;
        while header < origin - 2.0 {
            for column in &columns {
                for x in column.clone() {
                    let offset = ((header * width as f64 + x as f64) * 4.0) as usize;
                    let rgb = &pixels[offset..offset + 3];
                    if chroma(rgb) < 16 && (luminance(rgb) - background).abs() > 40.0 {
                        text += 1;
                    }
                }
            }
            header += 1.0;
        }
        if f64::from(text) < inner_width as f64 * 0.1 {
            return Err(Failure::Start);
        }
    }

    let blocks = collect_blocks(&flags, width, rows, &columns, origin, slope)?;
    for (slot, busy) in buffers
        .slots
        .as_chunks::<3>()
        .0
        .iter()
        .zip(&mut buffers.busy)
    {
        *busy = u8::from(blocks.iter().any(|block| {
            if block.day as f64 != (slot[0] / 100.0).floor() {
                return false;
            }
            if period_grid {
                let period = slot[0] % 100.0;
                block.to.min(period) - block.from.max(period - 1.0) >= 0.2
            } else {
                let (start, end) = (slot[1], slot[2]);
                !start.is_nan()
                    && !end.is_nan()
                    && (540.0 + block.to * 60.0).min(end) - (540.0 + block.from * 60.0).max(start)
                        >= 10.0
            }
        }));
    }
    Ok(blocks.len())
}
