/* Seasonal greeting.
   Christmas: from now until 24 December. New Year: 25 December to 1 January.
   Uses the visitor's local date. Test with ?xmas or ?newyear in the URL. */
(function () {
  var now = new Date(), m = now.getMonth(), d = now.getDate();
  var q = location.search;
  var mode = null;
  if (/[?&]xmas\b/.test(q)) mode = 'xmas';
  else if (/[?&]newyear\b/.test(q)) mode = 'newyear';
  else if (m === 11 && d >= 17 && d <= 24) mode = 'xmas';
  else if ((m === 11 && d >= 25) || (m === 0 && d === 1)) mode = 'newyear';
  if (!mode) return;

  var free = 'https://payhip.com/b/wIOjx';
  var xmas = mode === 'xmas';
  var css = document.createElement('style');
  css.textContent =
    '#xmas-bar{position:sticky;top:0;z-index:50;color:#fbeed7;font-family:Lora,Georgia,serif;text-align:center;' +
    'padding:.7rem 2.6rem .7rem 1rem;font-size:1rem;line-height:1.4;box-shadow:0 2px 10px rgba(0,0,0,.35);' +
    'background:' + (xmas ? 'linear-gradient(90deg,#5b0f14,#8a1c22,#5b0f14)' : 'linear-gradient(90deg,#14122b,#2c2450,#14122b)') + '}' +
    '#xmas-bar b{font-family:"Cormorant Garamond",Georgia,serif;font-size:1.25rem;letter-spacing:.02em;color:' + (xmas ? '#fbeed7' : '#ffd98a') + '}' +
    '#xmas-bar a{color:#ffd98a;text-decoration:underline;white-space:nowrap}' +
    '#xmas-bar button{position:absolute;right:.6rem;top:50%;transform:translateY(-50%);background:none;border:0;color:#fbeed7;font-size:1.4rem;cursor:pointer;line-height:1}' +
    '#xmas-snow{position:fixed;inset:0;pointer-events:none;z-index:40}';
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.id = 'xmas-bar';
  bar.innerHTML = (xmas
    ? '<b>Merry Christmas from Allan S</b> &nbsp;·&nbsp; I hope you have a cosy Christmas with a good story. ' +
      'Here is one for free: <a href="' + free + '">Bound by Blood and Moon</a>'
    : '<b>Happy New Year from Allan S</b> &nbsp;·&nbsp; I hope you, your family and your friends have a wonderful start to the new year.') +
    ' <button aria-label="Close">×</button>';
  document.body.insertBefore(bar, document.body.firstChild);
  bar.querySelector('button').onclick = function () { bar.remove(); };

  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var c = document.createElement('canvas');
  c.id = 'xmas-snow';
  document.body.appendChild(c);
  var g = c.getContext('2d'), W, H, flakes = [];
  function size() { W = c.width = innerWidth; H = c.height = innerHeight; }
  size(); addEventListener('resize', size);
  var gold = ['255,217,138', '255,240,200', '240,190,110'];
  var n = Math.min(120, Math.round(innerWidth / 10));
  for (var i = 0; i < n; i++) flakes.push({
    x: Math.random() * W, y: Math.random() * H,
    r: 1 + Math.random() * 2.6, s: .3 + Math.random() * .9, d: Math.random() * 6.28,
    col: xmas ? '255,255,255' : gold[i % 3], t: Math.random() * 6.28
  });
  (function tick() {
    g.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.s; f.d += .01; f.x += Math.sin(f.d) * .4; f.t += .08;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      var a = xmas ? .85 : .45 + .45 * Math.abs(Math.sin(f.t));
      g.fillStyle = 'rgba(' + f.col + ',' + a + ')';
      g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.28); g.fill();
    }
    requestAnimationFrame(tick);
  })();
})();
