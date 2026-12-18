import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Pinball

Shared.ArcadeCanvas {
  bgmTrack: "bgm_arcade.ogg"

  engine: ({
    createGame: Pinball.createGame,
    stepGame: Pinball.stepGame,
    renderGame: Pinball.renderGame,
    setInput: Pinball.setInput,
    clearInputs: Pinball.clearInputs,
    triggerDropIn: Pinball.triggerDropIn,
    toggleManualMode: Pinball.toggleManualMode,
    restartGame: Pinball.restartGame,
    nextStage: Pinball.nextStage,
    generateRandom: Pinball.generateRandom,
    jumpToStage: Pinball.jumpToStage,
    setThemeName: Pinball.setThemeName,
    loadSavedScores: Pinball.loadSavedScores
  })
}
