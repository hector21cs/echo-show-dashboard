const Alexa = require('ask-sdk-core');

// 1. URL pública de tu panel en GitHub Pages
const WEB_APP_URL = 'https://hector21cs.github.io/echo-show-dashboard/';

// 2. URL y token de tu Google Apps Script (solo viven aquí, en tu Skill privada)
const GOOGLE_API_URL = 'PEGA_AQUI_TU_URL_DE_APPS_SCRIPT';
const GOOGLE_API_TOKEN = 'PEGA_AQUI_TU_TOKEN_SECRETO';

const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
  },
  handle(handlerInput) {
    const supportedInterfaces = Alexa.getSupportedInterfaces(handlerInput.requestEnvelope);
    const htmlInterface = supportedInterfaces && supportedInterfaces['Alexa.Presentation.HTML'];

    if (!htmlInterface) {
      return handlerInput.responseBuilder
        .speak(
          'Este dispositivo no tiene activada la pantalla web. ' +
          'Ábrelo desde tu Echo Show y asegúrate de activar Alexa Web API for Games en la consola.'
        )
        .getResponse();
    }

    const htmlStartDirective = {
      type: 'Alexa.Presentation.HTML.Start',
      data: {
        userName: 'Héctor',
        apiUrl: GOOGLE_API_URL,
        apiToken: GOOGLE_API_TOKEN
      },
      request: {
        uri: WEB_APP_URL,
        method: 'GET'
      },
      configuration: {
        timeoutInSeconds: 300
      }
    };

    return handlerInput.responseBuilder
      .speak('Abriendo tu panel.')
      .addDirective(htmlStartDirective)
      .getResponse();
  }
};

const RefreshIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'RefreshIntent'
    );
  },
  handle(handlerInput) {
    const supportedInterfaces = Alexa.getSupportedInterfaces(handlerInput.requestEnvelope);
    if (!supportedInterfaces || !supportedInterfaces['Alexa.Presentation.HTML']) {
      return handlerInput.responseBuilder
        .speak('No tengo el panel abierto en pantalla.')
        .getResponse();
    }

    return handlerInput.responseBuilder
      .speak('Actualizando los datos.')
      .addDirective({
        type: 'Alexa.Presentation.HTML.HandleMessage',
        message: {
          action: 'refresh'
        }
      })
      .getResponse();
  }
};

const ProcessHTMLMessageHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'Alexa.Presentation.HTML.Message';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.getResponse();
  }
};

const HelpIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent'
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak('Puedes tocar las tareas o la lista de la compra en la pantalla, o decir actualiza para recargar los datos.')
      .reprompt('Di actualiza o toca la pantalla para interactuar.')
      .getResponse();
  }
};

const CancelAndStopIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      (Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.CancelIntent' ||
        Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent' ||
        Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.NavigateHomeIntent')
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak('Hasta luego.')
      .withShouldEndSession(true)
      .getResponse();
  }
};

const FallbackIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent'
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak('No te he entendido. Puedes decir actualiza para recargar el panel.')
      .getResponse();
  }
};

const SessionEndedRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.getResponse();
  }
};

const ErrorHandler = {
  canHandle() {
    return true;
  },
  handle(handlerInput, error) {
    console.error('Error en la skill:', error);
    return handlerInput.responseBuilder
      .speak('Ha ocurrido un problema al abrir tu panel. Inténtalo de nuevo.')
      .getResponse();
  }
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    RefreshIntentHandler,
    ProcessHTMLMessageHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .lambda();
