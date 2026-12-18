import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Platformer

Shared.ArcadeCanvas {
  bgmTrack: "bgm_platformer.ogg"

  engine: ({
    createGame: function(opts) {
      opts = opts || {}
      return Platformer.createGame(
        !!opts.manualMode,
        opts.initialStage || 0,
        !!opts.randomMode,
        opts.initialSeed || 0
      )
    },
    stepGame: Platformer.stepGame,
    renderGame: Platformer.renderGame,
    setInput: function(state, name, active) {
      if (name === "left" || name === "right") Platformer.setInput(state, name, active)
      else if (name === "primary" || name === "up") Platformer.setInput(state, "jump", active)
      else if (name === "secondary") Platformer.setInput(state, "dash", active)
    },
    clearInputs: function(state) {
      Platformer.setInput(state, "left", false)
      Platformer.setInput(state, "right", false)
      Platformer.setInput(state, "jump", false)
    },
    triggerDropIn: Platformer.triggerDropIn,
    toggleManualMode: Platformer.toggleManualMode,
    restartGame: Platformer.restartStage,
    nextStage: function(state) {
      if (state.stageIndex < 0) Platformer.generateRandomStage(state, 0)
      else Platformer.jumpToStage(state, state.stageIndex + 1)
    },
    generateRandom: Platformer.generateRandomStage,
    jumpToStage: Platformer.jumpToStage,
    setThemeName: Platformer.setThemeName,
    loadSavedScores: Platformer.loadSavedScores
  })
}
