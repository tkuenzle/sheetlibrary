"""Build the 5.5 review page (round 3 next to round 2): per song, the sheet moved to the recording's key next to
the plain and the Claude result, with the audio, and marks the owner can copy back.
Throwaway.  usage: python3 -I review.py <work dir> <aligner> <out.html>
"""
import base64, json, os, sys

S, AL, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
shifts = json.load(open(f"{S}/results/shifts.json"))
songs = []
FIRST = [s for s in os.environ.get("FIRST", "").split(",") if s]  # songs to list first
for slug in FIRST + [x for x in sorted(os.listdir(f"{S}/results")) if x not in FIRST]:
    d = f"{S}/results/{slug}"
    if not os.path.isfile(f"{d}/answer3-{AL}-claudefree-sheet.json"):
        continue
    al = json.load(open(f"{d}/align.json", encoding="utf-8"))
    starts, ends = {}, {}
    for w in al[AL]:
        starts.setdefault(w["line"], w["t0"])
        ends[w["line"]] = w["t0"]
    title = json.load(open(f"{S}/dataset/songs/{slug}/expected.json", encoding="utf-8"))["title"]
    songs.append({
        "slug": slug, "title": title, "shift": shifts.get(slug, 0),
        "starts": [round(starts[i], 2) for i in range(len(al["lines"]))],
        "sheet": json.load(open(f"{d}/expected-moved.json", encoding="utf-8")),
        "long": [round(ends[i] - starts[i]) for i in range(len(al["lines"]))],
        "r1": json.load(open(f"{d}/answer2-{AL}-claude-sheet.json", encoding="utf-8")),
        "plain": json.load(open(f"{d}/answer3-{AL}-sheet.json", encoding="utf-8")),
        "claude": json.load(open(f"{d}/answer3-{AL}-claudefree-sheet.json", encoding="utf-8")),
        "audio": base64.b64encode(open(f"{d}/song-review.mp3", "rb").read()).decode(),
    })

audio_tags = "\n".join(f'<script type="text/plain" id="a-{s["slug"]}">{s.pop("audio")}</script>' for s in songs)
data = json.dumps(songs, ensure_ascii=False).replace("</", "<\\/")

page = """<!DOCTYPE html>
<html lang="de-CH"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Audio spike: chord review, round 3</title>
<style>
  :root { color-scheme: light dark; --wrong: #dc2626; --place: #d97706; --chord: #2563eb; }
  body { font: 16px/1.4 system-ui, sans-serif; margin: 0 auto; padding: 0 1rem 6rem; max-width: 120rem; }
  header { position: sticky; top: 0; background: Canvas; padding: .6rem 0; border-bottom: 1px solid #8884; z-index: 2; }
  .row { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
  select, button, textarea { font: inherit; }
  audio { width: 100%; margin-top: .4rem; }
  .help { font-size: .85rem; opacity: .75; }
  .cols { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem; margin-top: 1rem; }
  @media (max-width: 90rem) { .cols { grid-template-columns: 1fr 1fr; } }
  .r1 { opacity: .8; }
  .warn { font-size: .75rem; color: var(--place); margin-left: .5rem; align-self: center; }
  h3 { margin: .2rem 0 .4rem; font-size: 1rem; }
  h3 small { font-weight: normal; opacity: .7; }
  h4 { font-size: .75rem; text-transform: uppercase; letter-spacing: .06em; opacity: .6; margin: 1.1rem 0 .1rem; }
  .line { display: flex; flex-wrap: wrap; align-items: flex-end; margin: .15rem 0; min-height: 2.6em; }
  .line.timed { cursor: pointer; }
  .line.timed:hover { background: #8881; }
  .seg { display: inline-flex; flex-direction: column; white-space: pre; }
  .ch { color: var(--chord); font-weight: 600; font-size: .9rem; min-height: 1.3em; padding-right: .35em; }
  .ch span { border-radius: 4px; padding: 0 2px; }
  .mark .ch span { cursor: pointer; }
  .ch span.wrong { background: var(--wrong); color: white; }
  .ch span.place { background: var(--place); color: white; }
  .count { font-size: .85rem; margin-left: .4rem; }
  textarea { width: 100%; min-height: 3.5em; margin-top: .3rem; box-sizing: border-box; }
  .legend span { margin-right: 1rem; font-size: .85rem; }
  .legend i { display: inline-block; width: .8rem; height: .8rem; border-radius: 3px; vertical-align: -1px; margin-right: .25rem; }
</style></head><body>
<header>
  <div class="row">
    <select id="song"></select>
    <span id="shift" class="help"></span>
    <span style="flex:1"></span>
    <button data-rate="1">1×</button><button data-rate="0.75">0.75×</button>
    <button id="copy">Copy all marks</button>
  </div>
  <audio id="audio" controls></audio>
  <div class="legend help">
    Click a line to hear it. Click a chord in either Round 3 column to mark it:
    <span><i style="background:var(--wrong)"></i>wrong chord</span>
    <span><i style="background:var(--place)"></i>right chord, wrong syllable</span>
    click again to clear. Missing chords and anything else go in the notes. <span>⚠ = a line sung over more than 15 s: the lyrics probably leave out a repeat there.</span>
  </div>
</header>
<div class="row" style="margin-top:.8rem">
  <label style="flex:1">Overall: are the chords in Round 3 better than in Round 2? Which Round 3 column would you rather start editing from?
    <textarea id="match"></textarea></label>
</div>
<div class="cols">
  <section><h3>Sheet <small id="sheetnote"></small></h3><div id="c-sheet"></div></section>
  <section class="r1"><h3>Round 2 <small>with Claude, what you saw before</small> <span class="count" id="n-r1"></span></h3><div id="c-r1"></div></section>
  <section class="mark"><h3>Round 3 plain <span class="count" id="n-plain"></span></h3>
    <textarea id="notes-plain" placeholder="Notes on Round 3 plain"></textarea><div id="c-plain"></div></section>
  <section class="mark"><h3>Round 3 with Claude <span class="count" id="n-claude"></span></h3>
    <textarea id="notes-claude" placeholder="Notes on Round 3 with Claude"></textarea><div id="c-claude"></div></section>
</div>
""" + audio_tags + """
<script>
const SONGS = """ + data + """;
const NOTES = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const sel = document.getElementById('song'), audio = document.getElementById('audio');
const store = JSON.parse(localStorage.getItem('audio-spike-marks-round3') || '{}');
const save = () => localStorage.setItem('audio-spike-marks-round3', JSON.stringify(store));
let song, url;
SONGS.forEach((s, i) => sel.add(new Option(s.title, i)));
const chordName = c => c.root + (c.suffix || '') + (c.bass ? '/' + c.bass : '');
function marksOf(slug) { return store[slug] ||= {match: '', plain: {notes: '', marks: {}}, claude: {notes: '', marks: {}}}; }

function renderSheet(el, sheet, version) {
  el.replaceChildren();
  let lyric = 0;
  const m = version && marksOf(song.slug)[version];
  sheet.sections.forEach((sec, si) => {
    const h = document.createElement('h4'); h.textContent = sec.label || '\\u00a0'; el.append(h);
    sec.lines.forEach((line, li) => {
      const div = document.createElement('div'); div.className = 'line';
      const sung = line.text.trim() !== '';
      let warn = null;
      if (sung) {
        const long = song.long[lyric];
        if (long > 15) { warn = document.createElement('span'); warn.className = 'warn'; warn.textContent = `⚠ sung over ${long} s`; }
        const t = song.starts[lyric++];
        if (t !== undefined) { div.classList.add('timed'); div.onclick = () => { audio.currentTime = Math.max(0, t - 1); audio.play(); }; }
      }
      const cuts = [...new Set([0, ...line.chords.map(c => c.at)])].sort((a, b) => a - b);
      cuts.forEach((at, k) => {
        const seg = document.createElement('span'); seg.className = 'seg';
        const top = document.createElement('span'); top.className = 'ch';
        line.chords.forEach((c, ci) => {
          if (c.at !== at) return;
          const s = document.createElement('span'); s.textContent = chordName(c);
          if (m) {
            const word = (line.text.slice(at).split(' ')[0] || '(end)');
            const id = `${si}.${li}.${ci}`;
            const where = `${sec.label || 'Section ' + (si + 1)}, line ${li + 1}: ${chordName(c)} at '${word}'`;
            if (m.marks[id]) s.className = m.marks[id].kind;
            s.onclick = ev => {
              ev.stopPropagation();
              const next = {undefined: 'wrong', wrong: 'place', place: undefined}[m.marks[id]?.kind];
              if (next) m.marks[id] = {kind: next, where}; else delete m.marks[id];
              s.className = next || ''; save(); counts();
            };
          }
          top.append(s);
        });
        const txt = document.createElement('span');
        txt.textContent = line.text.slice(at, cuts[k + 1] ?? line.text.length) || '\\u00a0';
        seg.append(top, txt); div.append(seg);
      });
      if (warn) div.append(warn);
      el.append(div);
    });
  });
}
function counts() {
  for (const v of ['plain', 'claude']) {
    const all = Object.values(marksOf(song.slug)[v].marks);
    const total = song[v].sections.reduce((n, s) => n + s.lines.reduce((m, l) => m + l.chords.length, 0), 0);
    document.getElementById('n-' + v).textContent =
      `${total} chords · ${all.filter(x => x.kind === 'wrong').length} wrong · ${all.filter(x => x.kind === 'place').length} wrong syllable`;
  }
}
function load(i) {
  song = SONGS[i];
  if (url) URL.revokeObjectURL(url);
  const b = atob(document.getElementById('a-' + song.slug).textContent);
  url = URL.createObjectURL(new Blob([Uint8Array.from(b, c => c.charCodeAt(0))], {type: 'audio/mpeg'}));
  audio.src = url;
  const total = song.r1.sections.reduce((n, s) => n + s.lines.reduce((m, l) => m + l.chords.length, 0), 0);
  document.getElementById('n-r1').textContent = `${total} chords`;
  renderSheet(document.getElementById('c-r1'), song.r1, null);
  const sh = song.shift > 6 ? song.shift - 12 : song.shift;
  document.getElementById('sheetnote').textContent = sh ? `moved ${sh > 0 ? 'up' : 'down'} ${Math.abs(sh)} semitone${Math.abs(sh) > 1 ? 's' : ''} to the recording` : 'in the recording\\'s key';
  document.getElementById('shift').textContent = '';
  renderSheet(document.getElementById('c-sheet'), song.sheet, null);
  renderSheet(document.getElementById('c-plain'), song.plain, 'plain');
  renderSheet(document.getElementById('c-claude'), song.claude, 'claude');
  const m = marksOf(song.slug);
  for (const [id, get, set] of [['match', () => m.match, v => m.match = v],
                                ['notes-plain', () => m.plain.notes, v => m.plain.notes = v],
                                ['notes-claude', () => m.claude.notes, v => m.claude.notes = v]]) {
    const el = document.getElementById(id); el.value = get(); el.oninput = () => { set(el.value); save(); };
  }
  counts();
}
document.getElementById('copy').onclick = async () => {
  const out = [];
  for (const s of SONGS) {
    const m = marksOf(s.slug);
    out.push(`## ${s.title} (${s.slug})`, `Overall: ${m.match || '-'}`);
    for (const v of ['plain', 'claude']) {
      const marks = Object.values(m[v].marks);
      out.push(`${v === 'plain' ? 'round 3 plain' : 'round 3 with Claude'}: ${marks.filter(x => x.kind === 'wrong').length} wrong, ${marks.filter(x => x.kind === 'place').length} wrong syllable. Notes: ${m[v].notes || '-'}`);
      marks.forEach(x => out.push(`  - ${x.kind === 'wrong' ? 'wrong chord' : 'wrong syllable'}: ${x.where}`));
    }
    out.push('');
  }
  await navigator.clipboard.writeText(out.join('\\n'));
  document.getElementById('copy').textContent = 'Copied';
  setTimeout(() => document.getElementById('copy').textContent = 'Copy all marks', 1500);
};
sel.onchange = () => load(sel.value);
document.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => audio.playbackRate = +b.dataset.rate);
load(0);
</script></body></html>"""
open(OUT, "w", encoding="utf-8").write(page)
print(OUT, f"{os.path.getsize(OUT) / 1e6:.1f} MB, {len(songs)} songs")
