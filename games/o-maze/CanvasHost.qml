import QtQuick
import "../../shared" as Shared
import "engine/game.js" as OMaze

Shared.ArcadeCanvas {
  bgmTrack: "bgm_arcade.ogg"

  engine: ({
    createGame: OMaze.createGame,
    stepGame: OMaze.stepGame,
    renderGame: OMaze.renderGame,
    setInput: OMaze.setInput,
    clearInputs: OMaze.clearInputs,
    triggerDropIn: OMaze.triggerDropIn,
    toggleManualMode: OMaze.toggleManualMode,
    restartGame: OMaze.restartGame,
    nextStage: OMaze.nextStage,
    generateRandom: OMaze.generateRandom,
    jumpToStage: OMaze.jumpToStage,
    setThemeName: OMaze.setThemeName,
    loadSavedScores: OMaze.loadSavedScores
  })
}
