/* Видиво Legacy (ES5, без const/let/arrow/template/class/Promise/fetch/innerHTML) */
(function () {
  'use strict';

  var PLAYLIST = [
    {
      id: 'carpathians',
      title: 'Карпати на світанку',
      mp4: '../media/carpathians-dawn.mp4',
      webm: '../media/carpathians-dawn.webm',
      poster: '../media/carpathians-poster.jpg',
      vtt: '../media/carpathians-dawn.uk.vtt',
      duration: '00:18'
    },
    {
      id: 'kyiv',
      title: 'Вечірній Київ: вогні Дніпра',
      mp4: '../media/kyiv-evening.mp4',
      webm: '../media/kyiv-evening.webm',
      poster: '../media/kyiv-poster.jpg',
      vtt: '../media/kyiv-evening.uk.vtt',
      duration: '00:16'
    },
    {
      id: 'steppe',
      title: 'Степові обрії України',
      mp4: '../media/steppe-horizons.mp4',
      webm: '../media/steppe-horizons.webm',
      poster: '../media/steppe-poster.jpg',
      vtt: '../media/steppe-horizons.uk.vtt',
      duration: '00:15'
    }
  ];

  var currentIndex = 0;
  var currentObjectUrl = null;

  var videoEl = document.getElementById('legacy-video');
  var btnPlay = document.getElementById('legacy-btn-play');
  var btnBack = document.getElementById('legacy-btn-back');
  var btnFwd = document.getElementById('legacy-btn-fwd');
  var speedSelect = document.getElementById('legacy-speed');
  var btnFs = document.getElementById('legacy-btn-fs');
  var fileInput = document.getElementById('legacy-file-input');
  var titleEl = document.getElementById('legacy-video-title');
  var statusEl = document.getElementById('legacy-status');
  var playlistEl = document.getElementById('legacy-playlist');

  if (!videoEl || !playlistEl) {
    return;
  }

  function addEvent(el, evt, handler) {
    if (!el) {
      return;
    }
    if (el.addEventListener) {
      el.addEventListener(evt, handler, false);
    } else if (el.attachEvent) {
      el.attachEvent('on' + evt, handler);
    }
  }

  function setText(el, text) {
    if (!el) {
      return;
    }
    if (typeof el.textContent !== 'undefined') {
      el.textContent = text;
    } else {
      el.innerText = text;
    }
  }

  function pad2(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function formatSec(seconds) {
    if (typeof seconds !== 'number' || isNaN(seconds) || !isFinite(seconds) || seconds < 0) {
      return '00:00';
    }
    var total = Math.floor(seconds);
    var hrs = Math.floor(total / 3600);
    var mins = Math.floor((total % 3600) / 60);
    var secs = total % 60;
    if (hrs > 0) {
      return hrs + ':' + pad2(mins) + ':' + pad2(secs);
    }
    return pad2(mins) + ':' + pad2(secs);
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function updateStatus() {
    var cur = formatSec(videoEl.currentTime || 0);
    var dur = formatSec(videoEl.duration || 0);
    var stateText = videoEl.paused ? 'Пауза' : 'Відтворення';
    setText(statusEl, stateText + ' (' + cur + ' / ' + dur + ')');
    setText(btnPlay, videoEl.paused ? 'Відтворити' : 'Пауза');
  }

  function revokeOldObjectUrl() {
    var urlApi = window.URL || window.webkitURL;
    if (currentObjectUrl && urlApi && typeof urlApi.revokeObjectURL === 'function') {
      try {
        urlApi.revokeObjectURL(currentObjectUrl);
      } catch (e) {
        /* Ігноруємо */
      }
    }
    currentObjectUrl = null;
  }

  function loadTrack(index, shouldPlay) {
    var item = PLAYLIST[index];
    if (!item) {
      return;
    }
    currentIndex = index;
    revokeOldObjectUrl();

    clearChildren(videoEl);
    videoEl.removeAttribute('src');

    if (item.poster) {
      videoEl.setAttribute('poster', item.poster);
    } else {
      videoEl.removeAttribute('poster');
    }

    if (item.mp4) {
      var srcMp4 = document.createElement('source');
      srcMp4.setAttribute('src', item.mp4);
      srcMp4.setAttribute('type', 'video/mp4');
      videoEl.appendChild(srcMp4);
    }

    if (item.webm) {
      var srcWebm = document.createElement('source');
      srcWebm.setAttribute('src', item.webm);
      srcWebm.setAttribute('type', 'video/webm');
      videoEl.appendChild(srcWebm);
    }

    if (item.vtt) {
      var trackEl = document.createElement('track');
      trackEl.setAttribute('kind', 'subtitles');
      trackEl.setAttribute('srclang', 'uk');
      trackEl.setAttribute('label', 'Українська');
      trackEl.setAttribute('src', item.vtt);
      trackEl.setAttribute('default', 'default');
      videoEl.appendChild(trackEl);
    }

    setText(titleEl, item.title);
    renderPlaylist();

    try {
      videoEl.load();
      var rate = parseFloat(speedSelect ? speedSelect.value : '1');
      if (!isNaN(rate) && rate > 0) {
        videoEl.playbackRate = rate;
      }
      if (shouldPlay && typeof videoEl.play === 'function') {
        videoEl.play();
      }
    } catch (e) {
      setText(statusEl, 'Натисніть «Відтворити» для запуску відео.');
    }
    updateStatus();
  }

  function renderPlaylist() {
    clearChildren(playlistEl);
    var i;
    for (i = 0; i < PLAYLIST.length; i += 1) {
      (function (idx) {
        var item = PLAYLIST[idx];
        var li = document.createElement('li');
        li.className = 'legacy-playlist-item';

        var btn = document.createElement('button');
        btn.setAttribute('type', 'button');
        btn.className = idx === currentIndex
          ? 'legacy-track-btn legacy-track-btn-active'
          : 'legacy-track-btn';
        setText(btn, (idx + 1) + '. ' + item.title + (item.duration ? ' (' + item.duration + ')' : ''));

        addEvent(btn, 'click', function () {
          loadTrack(idx, true);
        });

        li.appendChild(btn);
        playlistEl.appendChild(li);
      }(i));
    }
  }

  function togglePlay() {
    if (videoEl.paused || videoEl.ended) {
      try {
        videoEl.play();
      } catch (e) {
        /* Ігноруємо помилку автовідтворення */
      }
    } else {
      videoEl.pause();
    }
    updateStatus();
  }

  function seekBy(delta) {
    var dur = videoEl.duration;
    var target = (videoEl.currentTime || 0) + delta;
    if (target < 0) {
      target = 0;
    }
    if (typeof dur === 'number' && isFinite(dur) && dur > 0 && target > dur) {
      target = dur;
    }
    try {
      videoEl.currentTime = target;
    } catch (e) {
      /* Потік ще не завантажений */
    }
    updateStatus();
  }

  function enterFullscreen() {
    if (videoEl.requestFullscreen) {
      videoEl.requestFullscreen();
    } else if (videoEl.webkitRequestFullscreen) {
      videoEl.webkitRequestFullscreen();
    } else if (videoEl.webkitEnterFullscreen) {
      videoEl.webkitEnterFullscreen();
    } else if (videoEl.msRequestFullscreen) {
      videoEl.msRequestFullscreen();
    } else if (videoEl.mozRequestFullScreen) {
      videoEl.mozRequestFullScreen();
    } else {
      setText(statusEl, 'Повноекранний режим не підтримується цим браузером.');
    }
  }

  function handleLocalFile() {
    var urlApi = window.URL || window.webkitURL;
    if (!fileInput || !fileInput.files || !fileInput.files.length) {
      return;
    }
    if (!urlApi || typeof urlApi.createObjectURL !== 'function') {
      setText(statusEl, 'Цей браузер не підтримує відкриття локальних файлів.');
      return;
    }

    var file = fileInput.files[0];
    revokeOldObjectUrl();
    currentObjectUrl = urlApi.createObjectURL(file);

    clearChildren(videoEl);
    videoEl.removeAttribute('poster');
    videoEl.src = currentObjectUrl;
    currentIndex = -1;
    setText(titleEl, file.name || 'Локальний файл');
    renderPlaylist();

    try {
      videoEl.load();
      videoEl.play();
    } catch (e) {
      /* Очікуємо ручний запуск */
    }
    updateStatus();
  }

  addEvent(btnPlay, 'click', togglePlay);
  addEvent(btnBack, 'click', function () { seekBy(-10); });
  addEvent(btnFwd, 'click', function () { seekBy(10); });
  addEvent(btnFs, 'click', enterFullscreen);

  addEvent(speedSelect, 'change', function () {
    var val = parseFloat(speedSelect.value);
    if (!isNaN(val) && val > 0) {
      videoEl.playbackRate = val;
    }
  });

  addEvent(fileInput, 'change', handleLocalFile);
  addEvent(videoEl, 'play', updateStatus);
  addEvent(videoEl, 'pause', updateStatus);
  addEvent(videoEl, 'timeupdate', updateStatus);
  addEvent(videoEl, 'loadedmetadata', updateStatus);
  addEvent(videoEl, 'ended', function () {
    updateStatus();
    if (currentIndex >= 0 && currentIndex + 1 < PLAYLIST.length) {
      loadTrack(currentIndex + 1, true);
    }
  });

  addEvent(window, 'onpagehide' in window ? 'pagehide' : 'beforeunload', revokeOldObjectUrl);

  renderPlaylist();
  updateStatus();
}());
