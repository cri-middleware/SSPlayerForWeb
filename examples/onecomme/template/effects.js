// Plays SpriteStudio animations as stream effects, driven by OneComme (わんコメ) comments.
//
// A source turns its own payload into one of these events, and the stage only sees events:
//   { type: 'comment' | 'first' | 'gift' | 'member' | 'raid', tier?, amount?, currency?, name?, text?, service? }
// The stage picks animations by the event's name, so a creator sets up an effect by naming
// animations in SpriteStudio, not by writing code. See ../README.md for the names.
(function () {
  'use strict';

  var config = window.SS_EFFECTS || {};
  var SSAB = config.ssab || './effects.ssab';
  var RENAME = config.animations || {};
  var MAX_PLAYING = config.maxPlaying || 4;
  var MAX_QUEUED = config.maxQueued || 20;
  var MAX_REACTIONS_QUEUED = config.maxReactionsQueued || 3;
  var FADE_MS = config.fadeMs != null ? config.fadeMs : 200;
  var query = new URLSearchParams(location.search);
  var debug = query.has('debug');
  var log = function () { if (debug) console.log.apply(console, ['[ss-effects]'].concat([].slice.call(arguments))); };
  log('version', config.version || '-', 'player', config.player || '-');

  // Candidate roles for an event, most specific first; the first one the pack has plays.
  function candidates(ev) {
    switch (ev.type) {
      case 'gift': return ev.tier ? ['gift_' + ev.tier, 'gift'] : ['gift'];
      case 'first': return ['first', 'comment'];
      default: return [ev.type];
    }
  }

  // ---- stage ---------------------------------------------------------------------------------
  //
  // Two kinds of animation answer an event, and one event can have both:
  // - an effect drawn over the stream (`gift`): a player of its own, removed when the animation ends;
  // - the idle character acting it out (`idle_gift`): the idle player crossfades into it, and back
  //   to the idle loop when it ends. Reactions take turns; the ones that arrive meanwhile wait.

  var names = null;
  var idleName = null;
  var playing = 0;
  var queue = [];
  var reacting = false;
  var reactions = [];

  function actual(role) { return RENAME[role] || role; }

  function pick(roles) {
    for (var i = 0; i < roles.length; i++) {
      if (names.indexOf(actual(roles[i])) >= 0) return actual(roles[i]);
    }
    return null;
  }

  function spawn(animation) {
    var el = document.createElement('ss-player');
    el.setAttribute('src', SSAB);
    el.setAttribute('animation', animation);
    el.setAttribute('autoplay', '');
    document.body.appendChild(el);
    el.ready.then(function () { el.player.loopCount = 1; });
    el.addEventListener('animationfinished', function () {
      log('finished', animation);
      el.remove();
      playing--;
      next();
    });
    el.addEventListener('error', function (e) { console.error('[ss-effects]', animation, e.detail); });
  }

  function next() {
    while (playing < MAX_PLAYING && queue.length) {
      playing++;
      spawn(queue.shift());
    }
  }

  function react(animation) {
    log('react', animation);
    reacting = true;
    idle.player.loopCount = 1;
    idle.player.crossfade(0, animation, FADE_MS);
  }

  function play(ev) {
    if (!names) return;
    var roles = candidates(ev);
    var effect = pick(roles);
    var reaction = idleName ? pick(roles.map(function (r) { return 'idle_' + r; })) : null;
    log(ev.type, ev, '->', effect || '-', reaction || '-');
    if (effect) {
      queue.push(effect);
      if (queue.length > MAX_QUEUED) queue.shift();
      next();
    }
    if (reaction && !reacting) react(reaction);
    else if (reaction) {
      reactions.push(reaction);
      if (reactions.length > MAX_REACTIONS_QUEUED) reactions.shift();
    }
  }

  // The idle element doubles as the probe for which animations the pack has.
  var idle = document.createElement('ss-player');
  idle.setAttribute('src', SSAB);
  idle.addEventListener('load', function () {
    names = idle.player.getAnimationNames();
    log('animations', names);
    idleName = names.indexOf(actual('idle')) >= 0 ? actual('idle') : null;
    if (idleName) {
      idle.setAttribute('animation', idleName);
      idle.player.play();
    } else {
      idle.player.stop();
      idle.style.visibility = 'hidden';
    }
  });
  idle.addEventListener('animationfinished', function () {
    if (!reacting) return;
    var following = reactions.shift();
    if (following) return react(following);
    log('back to', idleName);
    reacting = false;
    idle.player.loopCount = -1;
    idle.player.crossfade(0, idleName, FADE_MS);
  });
  idle.addEventListener('error', function (e) { console.error('[ss-effects]', SSAB, e.detail); });
  document.body.appendChild(idle);

  // ---- OneComme source ------------------------------------------------------------------------

  var MEMBER_GIFTS = ['subscribe', 'sponsorgift', 'milestonechat'];
  var MEMBER_EVENTS = ['sub', 'resub', 'subgift'];

  function fromOneComme(c) {
    var d = c.data || {};
    if (c.service === 'system' || d.isUpdate) return null;
    var ev = { service: c.service, name: d.displayName || d.name, text: d.comment };
    var kind = d.event && d.event.kind;
    if (kind === 'raid') ev.type = 'raid';
    else if (MEMBER_EVENTS.indexOf(kind) >= 0 || MEMBER_GIFTS.indexOf(d.giftType) >= 0) ev.type = 'member';
    else if (d.hasGift) { ev.type = 'gift'; ev.tier = d.tier; ev.amount = d.price; ev.currency = d.unit; }
    else if (d.isFirstTime) ev.type = 'first';
    else ev.type = 'comment';
    return ev;
  }

  // Comments older than the page are the backlog OneComme hands over on connect, not new events.
  var openedAt = Date.now() - 10000;
  function isBacklog(c) {
    var t = c.data && c.data.timestamp;
    var ms = /^\d+$/.test(String(t)) ? Number(t) : Date.parse(t);
    return ms < openedAt;
  }

  if (window.OneSDK) {
    var sdk = window.OneSDK;
    sdk.ready().then(function () {
      sdk.setup({ mode: 'diff', permissions: sdk.usePermission([sdk.PERM.COMMENT]) });
      sdk.subscribe({
        action: 'comments',
        callback: function (comments) {
          comments.forEach(function (c) {
            if (isBacklog(c)) return;
            var ev = fromOneComme(c);
            if (ev) play(ev);
          });
        },
      });
      sdk.connect();
    });
  } else {
    console.warn('[ss-effects] OneSDK is not loaded: open this template from OneComme, or add ?demo to preview.');
  }

  // ---- demo: events on a timer, to preview a pack in a browser without OneComme ---------------

  if (query.has('demo')) {
    var demo = [
      { type: 'comment' }, { type: 'first' }, { type: 'gift', tier: 1 }, { type: 'comment' },
      { type: 'gift', tier: 4 }, { type: 'member' }, { type: 'gift', tier: 7 }, { type: 'raid' },
    ];
    var i = 0;
    setInterval(function () { play(demo[i++ % demo.length]); }, Number(query.get('demo')) || 2500);
  }

  window.SSEffects = { play: play, version: config.version };
})();
