import html2canvas from 'html2canvas'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import bgmSound from './assets/bgm.mp3'
import dadImage from './assets/dad.png'
import gameoverSound from './assets/gameover.mp3'
import hitSound from './assets/hit.mp3'
import kidImage from './assets/kid.png'
import momImage from './assets/mom.png'

const GAME_SECONDS = 45
const HOLE_COUNT = 9
const BEST_SCORE_KEY = 'family-whack-game-best-score'
const SOUND_ENABLED_KEY = 'family-whack-game-sound-enabled'
const COMBO_WINDOW_MS = 900
const COMBO_RESET_MS = 1200
const NEXT_MOLE_AFTER_HIT_MS = 140

const difficultyOptions = [
  { id: 'easy', label: '简单', interval: 1200 },
  { id: 'normal', label: '普通', interval: 850 },
  { id: 'hard', label: '困难', interval: 600 },
]

const defaultFamilyMemberPresets = [
  { canRemove: false, emoji: '👨', image: dadImage, key: 'dad', name: '爸爸' },
  { canRemove: false, emoji: '👩', image: momImage, key: 'mom', name: '妈妈' },
  { canRemove: false, emoji: '🧒', image: kidImage, key: 'kid', name: '小朋友' },
]

const extraFamilyMemberPresets = [
  { canRemove: true, emoji: '👦', image: null, key: 'olderBrother', name: '哥哥' },
  { canRemove: true, emoji: '👧', image: null, key: 'olderSister', name: '姐姐' },
  { canRemove: true, emoji: '👶', image: null, key: 'youngerBrother', name: '弟弟' },
  { canRemove: true, emoji: '👧', image: null, key: 'youngerSister', name: '妹妹' },
  { canRemove: true, emoji: '🐶', image: null, key: 'pet', name: '宠物' },
]

const acceptedImageTypes = ['image/png', 'image/jpeg', 'image/webp']
const acceptedImageExtensions = ['.png', '.jpg', '.jpeg', '.webp']
const gameRules = [
  '上传爸爸、妈妈和小朋友的头像',
  '选择游戏难度',
  '在时间结束前尽快点击出现的头像',
]
const encouragementWords = ['好！', '棒！', '命中！', '加油！', '太快啦！']
const particleColors = ['#f9d85f', '#ef6f48', '#4da3ff', '#b6efca', '#ff9a76']

function loadBestScore() {
  try {
    const savedScore = window.localStorage.getItem(BEST_SCORE_KEY)
    return savedScore ? Number(savedScore) || 0 : 0
  } catch {
    return 0
  }
}

function loadSoundEnabled() {
  try {
    const savedValue = window.localStorage.getItem(SOUND_ENABLED_KEY)
    return savedValue === null ? true : savedValue === 'true'
  } catch {
    return true
  }
}

function createInitialHitStats(members) {
  return members.reduce((stats, member) => {
    stats[member.key] = 0
    return stats
  }, {})
}

function getComboText(comboCount) {
  if (comboCount >= 9) {
    return '无敌快手！'
  }

  if (comboCount >= 5) {
    return '太快啦！'
  }

  return '连击！'
}

function createParticles(feedbackId) {
  const count = 5 + Math.floor(Math.random() * 4)

  return Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.45
    const distance = 34 + Math.random() * 34

    return {
      color: particleColors[index % particleColors.length],
      dx: `${Math.cos(angle) * distance}px`,
      dy: `${Math.sin(angle) * distance}px`,
      id: `${feedbackId}-${index}`,
    }
  })
}

function App() {
  const [gameState, setGameState] = useState('ready')
  const [selectedDifficulty, setSelectedDifficulty] = useState('normal')
  const [bestScore, setBestScore] = useState(loadBestScore)
  const [soundEnabled, setSoundEnabled] = useState(loadSoundEnabled)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS)
  const [familyMembers, setFamilyMembers] = useState(defaultFamilyMemberPresets)
  const [activeMole, setActiveMole] = useState(null)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [hitFeedbacks, setHitFeedbacks] = useState([])
  const [customAvatars, setCustomAvatars] = useState({})
  const [hitStats, setHitStats] = useState(() => createInitialHitStats(defaultFamilyMemberPresets))
  const [shareError, setShareError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const [manualShareText, setManualShareText] = useState('')
  const feedbackIdRef = useRef(0)
  const feedbackTimersRef = useRef([])
  const nextMoleTimerRef = useRef(null)
  const comboResetTimerRef = useRef(null)
  const lastHitAtRef = useRef(0)
  const customAvatarsRef = useRef(customAvatars)
  const bgmAudioRef = useRef(null)
  const gameoverAudioRef = useRef(null)
  const hitAudioRef = useRef(null)
  const shareCardRef = useRef(null)

  const holes = useMemo(() => Array.from({ length: HOLE_COUNT }, (_, index) => index), [])
  const playableFamilyMembers = useMemo(
    () =>
      familyMembers.map((member) => ({
        ...member,
        image: customAvatars[member.key]?.url || member.image,
      })),
    [customAvatars, familyMembers],
  )
  const nextFamilyMemberToAdd = extraFamilyMemberPresets.find(
    (preset) => !familyMembers.some((member) => member.key === preset.key),
  )
  const currentDifficulty = difficultyOptions.find((option) => option.id === selectedDifficulty)
  const isPlaying = gameState === 'playing'
  const isPaused = gameState === 'paused'
  const isHurryTime = isPlaying && timeLeft <= 5
  const comboVisible = isPlaying && combo >= 3

  function getScoreMessage(finalScore) {
    if (finalScore <= 5) {
      return '不错，再试一次！'
    }

    if (finalScore <= 15) {
      return '做得好！'
    }

    if (finalScore <= 30) {
      return '太棒了！'
    }

    return '打地鼠大师！'
  }

  function getShareText() {
    return `我刚玩了家庭打地鼠小游戏！\n最终得分：${score} 分\n最高连击：x${maxCombo}\n快来挑战一下吧！`
  }

  function scheduleComboReset() {
    if (comboResetTimerRef.current) {
      window.clearTimeout(comboResetTimerRef.current)
    }

    comboResetTimerRef.current = window.setTimeout(() => {
      setCombo(0)
      lastHitAtRef.current = 0
      comboResetTimerRef.current = null
    }, COMBO_RESET_MS)
  }

  async function saveScoreImage() {
    if (!shareCardRef.current) {
      setShareError('没有找到成绩卡片，请稍后再试。')
      return
    }

    setShareError('')

    try {
      const canvas = await html2canvas(shareCardRef.current, {
        backgroundColor: null,
        scale: Math.min(2, window.devicePixelRatio || 1),
        useCORS: true,
      })

      canvas.toBlob((blob) => {
        if (!blob) {
          const dataUrl = canvas.toDataURL('image/png')
          const openedWindow = window.open(dataUrl, '_blank')

          if (!openedWindow) {
            setShareError('图片已生成，但浏览器阻止了打开窗口，请长按成绩卡截图保存。')
          }

          return
        }

        const imageUrl = URL.createObjectURL(blob)
        const downloadLink = document.createElement('a')
        downloadLink.href = imageUrl
        downloadLink.download = 'family-whack-score.png'
        document.body.appendChild(downloadLink)
        downloadLink.click()
        downloadLink.remove()
        window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000)
      }, 'image/png')
    } catch {
      setShareError('保存成绩图失败了，可以直接截图分享这张成绩卡。')
    }
  }

  async function copyShareText() {
    const shareText = getShareText()
    setCopyStatus('')
    setManualShareText('')

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable')
      }

      await navigator.clipboard.writeText(shareText)
      setCopyStatus('分享文案已复制！')
    } catch {
      setManualShareText(shareText)
      setCopyStatus('当前浏览器不能自动复制，请手动复制下面的文案。')
    }
  }

  function playAudio(audioRef) {
    if (!soundEnabled || !audioRef.current) {
      return
    }

    audioRef.current.currentTime = 0
    void audioRef.current.play().catch(() => {})
  }

  function playHitSound() {
    playAudio(hitAudioRef)
  }

  function pauseBackgroundMusic() {
    bgmAudioRef.current?.pause()
  }

  function stopBackgroundMusic() {
    if (!bgmAudioRef.current) {
      return
    }

    bgmAudioRef.current.pause()
    bgmAudioRef.current.currentTime = 0
  }

  function playBackgroundMusic() {
    if (!soundEnabled || !bgmAudioRef.current) {
      return
    }

    void bgmAudioRef.current.play().catch(() => {})
  }

  function toggleSound() {
    setSoundEnabled((currentValue) => {
      const nextValue = !currentValue

      try {
        window.localStorage.setItem(SOUND_ENABLED_KEY, String(nextValue))
      } catch {
        // Sound still toggles for this session if localStorage is unavailable.
      }

      return nextValue
    })
  }

  function releaseObjectUrl(avatar) {
    if (avatar?.url) {
      URL.revokeObjectURL(avatar.url)
    }
  }

  function isAcceptedImage(file) {
    const fileName = file.name.toLowerCase()

    return (
      acceptedImageTypes.includes(file.type) ||
      acceptedImageExtensions.some((extension) => fileName.endsWith(extension))
    )
  }

  function handleAvatarUpload(memberKey, event) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''

    if (!file || !isAcceptedImage(file)) {
      return
    }

    const nextAvatar = {
      fileName: file.name,
      url: URL.createObjectURL(file),
    }

    setCustomAvatars((currentAvatars) => {
      releaseObjectUrl(currentAvatars[memberKey])

      return {
        ...currentAvatars,
        [memberKey]: nextAvatar,
      }
    })
  }

  function resetAvatars() {
    setCustomAvatars((currentAvatars) => {
      Object.values(currentAvatars).forEach(releaseObjectUrl)

      return {}
    })
  }

  function addFamilyMember() {
    if (!nextFamilyMemberToAdd) {
      return
    }

    setFamilyMembers((currentMembers) => [...currentMembers, nextFamilyMemberToAdd])
  }

  function removeFamilyMember(memberKey) {
    const memberToRemove = familyMembers.find((member) => member.key === memberKey)

    if (!memberToRemove?.canRemove) {
      return
    }

    setCustomAvatars((currentAvatars) => {
      releaseObjectUrl(currentAvatars[memberKey])
      const nextAvatars = { ...currentAvatars }
      delete nextAvatars[memberKey]
      return nextAvatars
    })
    setFamilyMembers((currentMembers) =>
      currentMembers.filter((member) => member.key !== memberKey || !member.canRemove),
    )
    setHitStats((currentStats) => {
      const nextStats = { ...currentStats }
      delete nextStats[memberKey]
      return nextStats
    })
  }

  function resetFamilyMembers() {
    setCustomAvatars((currentAvatars) => {
      Object.values(currentAvatars).forEach(releaseObjectUrl)
      return {}
    })
    setFamilyMembers(defaultFamilyMemberPresets)
    setHitStats(createInitialHitStats(defaultFamilyMemberPresets))
  }

  function resetRoundStats() {
    feedbackTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    feedbackTimersRef.current = []
    if (nextMoleTimerRef.current) {
      window.clearTimeout(nextMoleTimerRef.current)
      nextMoleTimerRef.current = null
    }
    if (comboResetTimerRef.current) {
      window.clearTimeout(comboResetTimerRef.current)
      comboResetTimerRef.current = null
    }
    lastHitAtRef.current = 0
    setScore(0)
    setTimeLeft(GAME_SECONDS)
    setActiveMole(null)
    setCombo(0)
    setMaxCombo(0)
    setHitFeedbacks([])
    setShareError('')
    setCopyStatus('')
    setManualShareText('')
    setHitStats(createInitialHitStats(familyMembers))
  }

  function startGame() {
    resetRoundStats()
    setGameState('playing')
    playBackgroundMusic()
  }

  function returnToStart() {
    resetRoundStats()
    setGameState('ready')
  }

  function pauseGame() {
    setGameState('paused')
    if (nextMoleTimerRef.current) {
      window.clearTimeout(nextMoleTimerRef.current)
      nextMoleTimerRef.current = null
    }
    if (comboResetTimerRef.current) {
      window.clearTimeout(comboResetTimerRef.current)
      comboResetTimerRef.current = null
    }
    pauseBackgroundMusic()
  }

  function resumeGame() {
    if (combo > 0) {
      lastHitAtRef.current = Date.now()
      scheduleComboReset()
    }
    setGameState('playing')
    playBackgroundMusic()
  }

  function quitGame() {
    resetRoundStats()
    setGameState('ready')
    stopBackgroundMusic()
  }

  function resetBestScore() {
    try {
      window.localStorage.removeItem(BEST_SCORE_KEY)
    } catch {
      // Keep the UI usable even if localStorage is unavailable.
    }

    setBestScore(0)
  }

  function pickRandomTarget() {
    if (playableFamilyMembers.length === 0) {
      setActiveMole(null)
      return
    }

    const nextHole = Math.floor(Math.random() * HOLE_COUNT)
    const nextMember = playableFamilyMembers[Math.floor(Math.random() * playableFamilyMembers.length)]

    setActiveMole({
      holeIndex: nextHole,
      memberKey: nextMember.key,
    })
  }

  function handleAvatarClick(index) {
    if (!isPlaying || index !== activeMole?.holeIndex) {
      return
    }

    const hitMember = playableFamilyMembers.find((member) => member.key === activeMole.memberKey)

    if (!hitMember) {
      return
    }

    // A successful tap scores once, then immediately hides the avatar.
    const now = Date.now()
    const nextCombo = now - lastHitAtRef.current < COMBO_WINDOW_MS ? combo + 1 : 1
    const scoreGain = nextCombo >= 5 ? 2 : 1
    const feedbackId = feedbackIdRef.current + 1
    const encouragement =
      encouragementWords[Math.floor(Math.random() * encouragementWords.length)]
    feedbackIdRef.current = feedbackId
    lastHitAtRef.current = now

    setCombo(nextCombo)
    setMaxCombo((currentMaxCombo) => Math.max(currentMaxCombo, nextCombo))
    setScore((currentScore) => currentScore + scoreGain)
    setHitStats((currentStats) => ({
      ...currentStats,
      [hitMember.key]: (currentStats[hitMember.key] || 0) + 1,
    }))
    setHitFeedbacks((currentFeedbacks) => [
      ...currentFeedbacks,
      {
        encouragement,
        hole: index,
        id: feedbackId,
        particles: createParticles(feedbackId),
        scoreGain,
      },
    ])
    setActiveMole(null)
    playHitSound()
    if (navigator.vibrate) {
      navigator.vibrate(30)
    }

    scheduleComboReset()

    const feedbackTimer = window.setTimeout(() => {
      setHitFeedbacks((currentFeedbacks) =>
        currentFeedbacks.filter((feedback) => feedback.id !== feedbackId),
      )
    }, 650)
    feedbackTimersRef.current.push(feedbackTimer)

    if (nextMoleTimerRef.current) {
      window.clearTimeout(nextMoleTimerRef.current)
    }

    nextMoleTimerRef.current = window.setTimeout(() => {
      pickRandomTarget()
      nextMoleTimerRef.current = null
    }, NEXT_MOLE_AFTER_HIT_MS)
  }

  useEffect(() => {
    if (!isPlaying || playableFamilyMembers.length === 0) {
      return undefined
    }

    pickRandomTarget()

    // During play, show a new random family avatar based on the selected difficulty.
    const spawnTimer = window.setInterval(() => {
      pickRandomTarget()
    }, currentDifficulty.interval)

    return () => window.clearInterval(spawnTimer)
  }, [currentDifficulty.interval, isPlaying, playableFamilyMembers])

  useEffect(() => {
    if (!isPlaying) {
      return undefined
    }

    // Count down once per second and finish exactly at zero.
    const countdownTimer = window.setInterval(() => {
      setTimeLeft((currentTime) => {
        if (currentTime <= 1) {
          window.clearInterval(countdownTimer)
          if (nextMoleTimerRef.current) {
            window.clearTimeout(nextMoleTimerRef.current)
            nextMoleTimerRef.current = null
          }
          if (comboResetTimerRef.current) {
            window.clearTimeout(comboResetTimerRef.current)
            comboResetTimerRef.current = null
          }
          setGameState('finished')
          setActiveMole(null)
          setCombo(0)
          stopBackgroundMusic()
          return 0
        }

        return currentTime - 1
      })
    }, 1000)

    return () => window.clearInterval(countdownTimer)
  }, [isPlaying])

  useEffect(() => {
    return () => {
      feedbackTimersRef.current.forEach((timer) => window.clearTimeout(timer))
      if (nextMoleTimerRef.current) {
        window.clearTimeout(nextMoleTimerRef.current)
      }
      if (comboResetTimerRef.current) {
        window.clearTimeout(comboResetTimerRef.current)
      }
      Object.values(customAvatarsRef.current).forEach(releaseObjectUrl)
      stopBackgroundMusic()
    }
  }, [])

  useEffect(() => {
    customAvatarsRef.current = customAvatars
  }, [customAvatars])

  useEffect(() => {
    const bgmAudio = new Audio(bgmSound)
    bgmAudio.loop = true
    bgmAudio.volume = 0.18
    bgmAudio.preload = 'auto'
    bgmAudioRef.current = bgmAudio

    const hitAudio = new Audio(hitSound)
    hitAudio.volume = 0.42
    hitAudio.preload = 'auto'
    hitAudioRef.current = hitAudio

    const gameoverAudio = new Audio(gameoverSound)
    gameoverAudio.volume = 0.38
    gameoverAudio.preload = 'auto'
    gameoverAudioRef.current = gameoverAudio

    return () => {
      bgmAudio.pause()
      gameoverAudio.pause()
      hitAudio.pause()
    }
  }, [])

  useEffect(() => {
    if (!soundEnabled) {
      pauseBackgroundMusic()
      return
    }

    if (isPlaying) {
      playBackgroundMusic()
    }
  }, [isPlaying, soundEnabled])

  useEffect(() => {
    if (gameState !== 'finished') {
      return
    }

    stopBackgroundMusic()
    playAudio(gameoverAudioRef)

    setBestScore((currentBestScore) => {
      if (score <= currentBestScore) {
        return currentBestScore
      }

      try {
        window.localStorage.setItem(BEST_SCORE_KEY, String(score))
      } catch {
        // The current game still works if localStorage cannot be written.
      }

      return score
    })
  }, [gameState, score])

  return (
    <main className="game-page">
      <section className="game-shell" aria-label="家庭打地鼠">
        <header className="game-header">
          <div>
            <p className="eyebrow">家庭小游戏</p>
            <h1>家庭打地鼠</h1>
            <p className="subtitle">上传家人的头像，一起来玩打地鼠！</p>
          </div>

          <div className="scoreboard" aria-live="polite">
            <div className="score-card best-card">
              <span>最高分</span>
              <strong>{bestScore}</strong>
            </div>
            <div className="score-card">
              <span>得分</span>
              <strong>{score}</strong>
            </div>
            <div className={`score-card time-card${isHurryTime ? ' hurry' : ''}`}>
              <span>时间</span>
              <strong>{timeLeft}s</strong>
            </div>
          </div>
        </header>

        <button
          className={`sound-toggle${soundEnabled ? ' on' : ''}`}
          onClick={toggleSound}
          type="button"
          aria-pressed={soundEnabled}
        >
          音效：{soundEnabled ? '开' : '关'}
        </button>

        {isHurryTime ? <div className="hurry-banner">快一点！</div> : null}
        {comboVisible ? (
          <div className="combo-banner" aria-live="polite">
            <span>{getComboText(combo)}</span>
            <strong>连击 x{combo}</strong>
          </div>
        ) : null}

        {(isPlaying || isPaused) ? (
          <div className="game-controls" aria-label="游戏控制">
            {isPaused ? (
              <button className="control-button resume" onClick={resumeGame} type="button">
                继续
              </button>
            ) : (
              <button className="control-button" onClick={pauseGame} type="button">
                暂停
              </button>
            )}
            <button className="control-button quit" onClick={quitGame} type="button">
              退出
            </button>
          </div>
        ) : null}

        <div
          className={`board-wrap${
            gameState === 'ready' || gameState === 'finished' ? ' menu-mode' : ''
          }`}
        >
          <div className="board" aria-label="九宫格打地鼠游戏区域">
            {holes.map((holeIndex) => {
              const activeMember =
                activeMole?.holeIndex === holeIndex
                  ? playableFamilyMembers.find((member) => member.key === activeMole.memberKey)
                  : null
              const isActive = Boolean(activeMember)
              const feedback = hitFeedbacks.find((item) => item.hole === holeIndex)

              return (
                <button
                  className={`hole-button${feedback ? ' hit-shake' : ''}`}
                  key={holeIndex}
                  onClick={() => handleAvatarClick(holeIndex)}
                  type="button"
                  aria-label={isActive ? `点击${activeMember.name}` : '空洞位'}
                >
                  <span className="hole-shadow" />
                  {isActive ? (
                    <span
                      className={`avatar${feedback ? ' avatar-hit' : ''}`}
                      aria-label={activeMember.name}
                    >
                      {activeMember.image ? (
                        <img
                          src={activeMember.image}
                          alt={activeMember.name}
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                          onLoad={(event) => {
                            event.currentTarget.style.display = 'block'
                          }}
                        />
                      ) : null}
                      <span className="avatar-fallback" aria-hidden="true">
                        {activeMember.emoji}
                      </span>
                    </span>
                  ) : null}
                  {feedback ? (
                    <span className="hit-pop" key={feedback.id} aria-hidden="true">
                      <strong>+{feedback.scoreGain}</strong>
                      <small>{feedback.encouragement}</small>
                    </span>
                  ) : null}
                  {feedback?.particles.map((particle) => (
                    <span
                      className="hit-particle"
                      key={particle.id}
                      style={{
                        '--particle-color': particle.color,
                        '--particle-x': particle.dx,
                        '--particle-y': particle.dy,
                      }}
                      aria-hidden="true"
                    />
                  ))}
                </button>
              )
            })}
          </div>

          {gameState !== 'playing' ? (
            <div className={`overlay ${gameState}-overlay`}>
              {gameState === 'finished' ? (
                <>
                  <p className="overlay-kicker">游戏结束</p>
                  <h2>最终得分：{score}</h2>
                  <p className="score-message">{getScoreMessage(score)}</p>
                  <p className="family-note">和家人一起再挑战一次吧！</p>
                  <div className="best-score-pill">最高分：{Math.max(bestScore, score)}</div>
                  <article className="share-card" ref={shareCardRef} aria-label="分享成绩卡片">
                    <span className="share-sparkle one" aria-hidden="true">
                      ★
                    </span>
                    <span className="share-sparkle two" aria-hidden="true">
                      ✦
                    </span>
                    <span className="share-sparkle three" aria-hidden="true">
                      ★
                    </span>
                    <p className="share-card-kicker">家庭打地鼠挑战</p>
                    <h3>我和家人一起挑战了 45 秒！</h3>
                    <div className="share-score-row">
                      <div>
                        <span>最终得分</span>
                        <strong>{score} 分</strong>
                      </div>
                      <div>
                        <span>最高分</span>
                        <strong>{Math.max(bestScore, score)} 分</strong>
                      </div>
                    </div>
                    <div className="share-combo">最高连击：x{maxCombo}</div>
                    <div className="share-stats">
                      {familyMembers.map((member) => (
                        <p key={member.key}>
                          打到{member.name}：{hitStats[member.key] || 0} 次
                        </p>
                      ))}
                    </div>
                    <p className="share-card-message">{getScoreMessage(score)}</p>
                    <p className="share-card-footer">快来和你的家人一起挑战吧！</p>
                  </article>
                  <div className="share-actions">
                    <button className="primary-button compact" onClick={saveScoreImage} type="button">
                      保存成绩图
                    </button>
                    <button className="secondary-button compact" onClick={copyShareText} type="button">
                      复制分享文案
                    </button>
                  </div>
                  <p className="share-help">手机如果没有自动下载，可以直接截图这张成绩卡保存。</p>
                  {shareError ? <p className="share-error">{shareError}</p> : null}
                  {copyStatus ? <p className="copy-status">{copyStatus}</p> : null}
                  {manualShareText ? (
                    <textarea
                      className="manual-share-text"
                      readOnly
                      value={manualShareText}
                      aria-label="手动复制分享文案"
                    />
                  ) : null}
                  <div className="hit-summary" aria-label="命中统计">
                    {familyMembers.map((member) => (
                      <p key={member.key}>
                        打到{member.name}：{hitStats[member.key] || 0} 次
                      </p>
                    ))}
                  </div>
                  <button className="primary-button" onClick={returnToStart} type="button">
                    再玩一次
                  </button>
                </>
              ) : isPaused ? (
                <>
                  <p className="overlay-kicker">已暂停</p>
                  <h2>休息一下再继续</h2>
                  <div className="best-score-pill">最高分：{bestScore}</div>
                  <div className="button-row">
                    <button className="primary-button" onClick={resumeGame} type="button">
                      继续
                    </button>
                    <button className="secondary-button danger" onClick={quitGame} type="button">
                      退出
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="overlay-kicker">准备好了吗？</p>
                  <h2>轻轻一点，开心得分</h2>
                  <p className="safe-note">这是一个搞笑小游戏，轻轻点头像就好啦！</p>
                  <div className="best-score-pill">最高分：{bestScore}</div>
                  <div className="rules-list" aria-label="游戏规则">
                    {gameRules.map((rule, index) => (
                      <div className="rule-item" key={rule}>
                        <span>{index + 1}</span>
                        <p>{rule}</p>
                      </div>
                    ))}
                  </div>
                  <div className="avatar-settings" aria-label="头像设置">
                    {familyMembers.map((member) => {
                      const customAvatar = customAvatars[member.key]
                      const previewImage = customAvatar?.url || member.image

                      return (
                        <div className="avatar-card" key={member.key}>
                          <div className="avatar-preview" aria-label={`${member.name}头像预览`}>
                            {previewImage ? (
                              <img
                                src={previewImage}
                                alt={`${member.name}头像`}
                                onError={(event) => {
                                  event.currentTarget.style.display = 'none'
                                }}
                                onLoad={(event) => {
                                  event.currentTarget.style.display = 'block'
                                }}
                              />
                            ) : null}
                            <span aria-hidden="true">{member.emoji}</span>
                          </div>
                          <strong>{member.name}</strong>
                          <label className="upload-button">
                            上传{member.name}头像
                            <input
                              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                              onChange={(event) => handleAvatarUpload(member.key, event)}
                              type="file"
                            />
                          </label>
                          <small>{customAvatar ? customAvatar.fileName : '默认头像'}</small>
                          {member.canRemove ? (
                            <button
                              className="remove-member-button"
                              onClick={() => removeFamilyMember(member.key)}
                              type="button"
                            >
                              移除
                            </button>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                  <div className="member-actions">
                    {nextFamilyMemberToAdd ? (
                      <button className="secondary-button" onClick={addFamilyMember} type="button">
                        添加家庭成员
                      </button>
                    ) : (
                      <p className="all-members-note">家庭成员已添加完</p>
                    )}
                    <button className="secondary-button" onClick={resetAvatars} type="button">
                      重置头像
                    </button>
                    <button className="secondary-button" onClick={resetFamilyMembers} type="button">
                      重置家庭成员
                    </button>
                  </div>
                  <div className="difficulty-picker" aria-label="选择难度">
                    {difficultyOptions.map((option) => (
                      <button
                        className={`difficulty-button${
                          selectedDifficulty === option.id ? ' selected' : ''
                        }`}
                        key={option.id}
                        onClick={() => setSelectedDifficulty(option.id)}
                        type="button"
                      >
                        <span>{option.label}</span>
                        <small>{option.interval}ms</small>
                      </button>
                    ))}
                  </div>
                  <button className="primary-button" onClick={startGame} type="button">
                    开始游戏
                  </button>
                  <button className="text-button" onClick={resetBestScore} type="button">
                    重置最高分
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export default App
