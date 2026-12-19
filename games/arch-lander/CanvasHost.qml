import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Lander

Shared.ArcadeCanvas {
  bgmTrack: "bgm_synth.ogg"

  engine: ({
    createGame: Lander.createGame,
    stepGame: Lander.stepGame,
    renderGame: Lander.renderGame,
    setInput: Lander.setInput,
    clearInputs: Lander.clearInputs,
    triggerDropIn: Lander.triggerDropIn,
    toggleManualMode: Lander.toggleManualMode,
    restartGame: Lander.restartGame,
    nextStage: Lander.nextStage,
    generateRandom: Lander.generateRandom,
    jumpToStage: Lander.jumpToStage,
    setThemeName: Lander.setThemeName,
    loadSavedScores: Lander.loadSavedScores
  })
}
