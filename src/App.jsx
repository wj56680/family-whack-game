import React, { useEffect, useMemo, useRef, useState } from 'react'
import dadImage from './assets/dad.png'
import kidImage from './assets/kid.png'
import momImage from './assets/mom.png'

const GAME_SECONDS = 30
const HOLE_COUNT = 9
const BEST_SCORE_KEY = 'family-whack-game-best-score'

const difficultyOptions = [
  { id: 'easy', label: 'Easy', interval: 1000 },
  { id: 'normal', label: 'Normal', interval: 700 },
  { id: 'hard', label: 'Hard', interval: 450 },
]

const hitSoundLoaders = import.meta.glob('./assets/hit.mp3', {
  import: 'default',
  query: '?url',
})

const defaultFamilyMembers = [
  { id: 'dad', emoji: '👨', image: dadImage, label: 'Dad', name: '爸爸', uploadText: 'Upload Dad' },
  { id: 'mom', emoji: '👩', image: momImage, label: 'Mom', name: '妈妈', uploadText: 'Upload Mom' },
  { id: 'kid', emoji: '🧒', image: kidImage, label: 'Kid', name: '小朋友', uploadText: 'Upload Kid' },
]

const acceptedImageTypes = ['image/png', 'image/jpeg', 'image/webp']
const acceptedImageExtensions = ['.png', '.jpg', '.jpeg', '.webp']
const gameRules = [
  'Upload family photos',
  'Choose difficulty',
  'Tap faces before time runs out',
]

function loadBestScore() {
  try {
    const savedScore = window.localStorage.getItem(BEST_SCORE_KEY)
    return savedScore ? Number(savedScore) || 0 : 0
  } catch {
    return 0
  }
}

function App() {
  const [gameState, setGameState] = useState('ready')
  const [selectedDifficulty, setSelectedDifficulty] = useState('normal')
  const [bestScore, setBestScore] = useState(loadBestScore)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS)
  const [activeHole, setActiveHole] = useState(null)
  const [activeMember, setActiveMember] = useState(null)
  const [hitFeedbacks, setHitFeedbacks] = useState([])
  const [customAvatars, setCustomAvatars] = useState({
    dad: null,
    mom: null,
    kid: null,
  })
  const [hitCounts, setHitCounts] = useState({
    dad: 0,
    mom: 0,
    kid: 0,
  })
  const feedbackIdRef = useRef(0)
  const feedbackTimersRef = useRef([])
  const customAvatarsRef = useRef(customAvatars)

  const holes = useMemo(() => Array.from({ length: HOLE_COUNT }, (_, index) => index), [])
  const familyMembers = useMemo(
    () =>
      defaultFamilyMembers.map((member) => ({
        ...member,
        image: customAvatars[member.id]?.url || member.image,
      })),
    [customAvatars],
  )
  const currentDifficulty = difficultyOptions.find((option) => option.id === selectedDifficulty)
  const isPlaying = gameState === 'playing'
  const isPaused = gameState === 'paused'
  const isHurryTime = isPlaying && timeLeft <= 5

  function getScoreMessage(finalScore) {
    if (finalScore <= 5) {
      return 'Nice try!'
    }

    if (finalScore <= 15) {
      return 'Good job!'
    }

    if (finalScore <= 30) {
      return 'Awesome!'
    }

    return 'Whack Master!'
  }

  function playHitSound() {
    const loadHitSound = hitSoundLoaders['./assets/hit.mp3']

    if (!loadHitSound) {
      return
    }

    loadHitSound()
      .then((soundUrl) => {
        const hitSound = new Audio(soundUrl)
        hitSound.volume = 0.45
        void hitSound.play().catch(() => {})
      })
      .catch(() => {})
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

  function handleAvatarUpload(memberId, event) {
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
      releaseObjectUrl(currentAvatars[memberId])

      return {
        ...currentAvatars,
        [memberId]: nextAvatar,
      }
    })
  }

  function resetAvatars() {
    setCustomAvatars((currentAvatars) => {
      Object.values(currentAvatars).forEach(releaseObjectUrl)

      return {
        dad: null,
        mom: null,
        kid: null,
      }
    })
  }

  function resetRoundStats() {
    feedbackTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    feedbackTimersRef.current = []
    setScore(0)
    setTimeLeft(GAME_SECONDS)
    setActiveHole(null)
    setActiveMember(null)
    setHitFeedbacks([])
    setHitCounts({
      dad: 0,
      mom: 0,
      kid: 0,
    })
  }

  function startGame() {
    resetRoundStats()
    setGameState('playing')
  }

  function returnToStart() {
    resetRoundStats()
    setGameState('ready')
  }

  function pauseGame() {
    setGameState('paused')
  }

  function resumeGame() {
    setGameState('playing')
  }

  function quitGame() {
    resetRoundStats()
    setGameState('ready')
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
    const nextHole = Math.floor(Math.random() * HOLE_COUNT)
    const nextMember = familyMembers[Math.floor(Math.random() * familyMembers.length)]

    setActiveHole(nextHole)
    setActiveMember(nextMember)
  }

  function handleAvatarClick(index) {
    if (!isPlaying || index !== activeHole) {
      return
    }

    // A successful tap scores once, then immediately hides the avatar.
    const feedbackId = feedbackIdRef.current + 1
    feedbackIdRef.current = feedbackId

    setScore((currentScore) => currentScore + 1)
    setHitCounts((currentCounts) => ({
      ...currentCounts,
      [activeMember.id]: currentCounts[activeMember.id] + 1,
    }))
    setHitFeedbacks((currentFeedbacks) => [...currentFeedbacks, { hole: index, id: feedbackId }])
    setActiveHole(null)
    setActiveMember(null)
    playHitSound()

    const feedbackTimer = window.setTimeout(() => {
      setHitFeedbacks((currentFeedbacks) =>
        currentFeedbacks.filter((feedback) => feedback.id !== feedbackId),
      )
    }, 650)
    feedbackTimersRef.current.push(feedbackTimer)
  }

  useEffect(() => {
    if (!isPlaying) {
      return undefined
    }

    pickRandomTarget()

    // During play, show a new random family avatar based on the selected difficulty.
    const spawnTimer = window.setInterval(() => {
      pickRandomTarget()
    }, currentDifficulty.interval)

    return () => window.clearInterval(spawnTimer)
  }, [currentDifficulty.interval, isPlaying])

  useEffect(() => {
    if (!isPlaying) {
      return undefined
    }

    // Count down once per second and finish exactly at zero.
    const countdownTimer = window.setInterval(() => {
      setTimeLeft((currentTime) => {
        if (currentTime <= 1) {
          window.clearInterval(countdownTimer)
          setGameState('finished')
          setActiveHole(null)
          setActiveMember(null)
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
      Object.values(customAvatarsRef.current).forEach(releaseObjectUrl)
    }
  }, [])

  useEffect(() => {
    customAvatarsRef.current = customAvatars
  }, [customAvatars])

  useEffect(() => {
    if (gameState !== 'finished') {
      return
    }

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
      <section className="game-shell" aria-label="Family Whack Game">
        <header className="game-header">
          <div>
            <p className="eyebrow">Family Whack Game</p>
            <h1>Family Whack-a-Mole</h1>
            <p className="subtitle">Upload your family faces and start whacking!</p>
          </div>

          <div className="scoreboard" aria-live="polite">
            <div className="score-card best-card">
              <span>Best</span>
              <strong>{bestScore}</strong>
            </div>
            <div className="score-card">
              <span>Score</span>
              <strong>{score}</strong>
            </div>
            <div className={`score-card time-card${isHurryTime ? ' hurry' : ''}`}>
              <span>Time</span>
              <strong>{timeLeft}s</strong>
            </div>
          </div>
        </header>

        {isHurryTime ? <div className="hurry-banner">Hurry up!</div> : null}

        {(isPlaying || isPaused) ? (
          <div className="game-controls" aria-label="Game controls">
            {isPaused ? (
              <button className="control-button resume" onClick={resumeGame} type="button">
                Resume
              </button>
            ) : (
              <button className="control-button" onClick={pauseGame} type="button">
                Pause
              </button>
            )}
            <button className="control-button quit" onClick={quitGame} type="button">
              Quit
            </button>
          </div>
        ) : null}

        <div
          className={`board-wrap${
            gameState === 'ready' || gameState === 'finished' ? ' menu-mode' : ''
          }`}
        >
          <div className="board" aria-label="3 by 3 whack game board">
            {holes.map((holeIndex) => {
              const isActive = holeIndex === activeHole && activeMember
              const feedback = hitFeedbacks.find((item) => item.hole === holeIndex)

              return (
                <button
                  className="hole-button"
                  key={holeIndex}
                  onClick={() => handleAvatarClick(holeIndex)}
                  type="button"
                  aria-label={isActive ? `点击${activeMember.name}` : '空洞位'}
                >
                  <span className="hole-shadow" />
                  {isActive ? (
                    <span className="avatar" aria-label={activeMember.name}>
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
                      <span className="avatar-fallback" aria-hidden="true">
                        {activeMember.emoji}
                      </span>
                    </span>
                  ) : null}
                  {feedback ? (
                    <span className="hit-pop" key={feedback.id} aria-hidden="true">
                      +1
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {gameState !== 'playing' ? (
            <div className={`overlay ${gameState}-overlay`}>
              {gameState === 'finished' ? (
                <>
                  <p className="overlay-kicker">Game Over</p>
                  <h2>Final Score: {score}</h2>
                  <p className="score-message">{getScoreMessage(score)}</p>
                  <div className="best-score-pill">Best Score: {Math.max(bestScore, score)}</div>
                  <div className="hit-summary" aria-label="命中统计">
                    <p>打到爸爸：{hitCounts.dad} 次</p>
                    <p>打到妈妈：{hitCounts.mom} 次</p>
                    <p>打到小朋友：{hitCounts.kid} 次</p>
                  </div>
                  <button className="primary-button" onClick={returnToStart} type="button">
                    Play Again
                  </button>
                </>
              ) : isPaused ? (
                <>
                  <p className="overlay-kicker">Paused</p>
                  <h2>Take a tiny break</h2>
                  <div className="best-score-pill">Best Score: {bestScore}</div>
                  <div className="button-row">
                    <button className="primary-button" onClick={resumeGame} type="button">
                      Resume
                    </button>
                    <button className="secondary-button danger" onClick={quitGame} type="button">
                      Quit
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="overlay-kicker">Ready?</p>
                  <h2>Tap fast, laugh loud</h2>
                  <div className="best-score-pill">Best Score: {bestScore}</div>
                  <div className="rules-list" aria-label="Game rules">
                    {gameRules.map((rule, index) => (
                      <div className="rule-item" key={rule}>
                        <span>{index + 1}</span>
                        <p>{rule}</p>
                      </div>
                    ))}
                  </div>
                  <div className="avatar-settings" aria-label="头像设置">
                    {defaultFamilyMembers.map((member) => {
                      const customAvatar = customAvatars[member.id]
                      const previewImage = customAvatar?.url || member.image

                      return (
                        <div className="avatar-card" key={member.id}>
                          <div className="avatar-preview" aria-label={`${member.label} avatar preview`}>
                            <img
                              src={previewImage}
                              alt={`${member.label} avatar`}
                              onError={(event) => {
                                event.currentTarget.style.display = 'none'
                              }}
                              onLoad={(event) => {
                                event.currentTarget.style.display = 'block'
                              }}
                            />
                            <span aria-hidden="true">{member.emoji}</span>
                          </div>
                          <strong>{member.label}</strong>
                          <label className="upload-button">
                            {member.uploadText}
                            <input
                              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                              onChange={(event) => handleAvatarUpload(member.id, event)}
                              type="file"
                            />
                          </label>
                          <small>{customAvatar ? customAvatar.fileName : 'Default avatar'}</small>
                        </div>
                      )
                    })}
                  </div>
                  <button className="secondary-button" onClick={resetAvatars} type="button">
                    Reset Avatars
                  </button>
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
                    Start Game
                  </button>
                  <button className="text-button" onClick={resetBestScore} type="button">
                    Reset Best Score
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
