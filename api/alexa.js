'use strict';

const WEB_APP_URL = process.env.WEB_APP_URL || 'https://echo-show-dashboard-seven.vercel.app/';
const GOOGLE_API_URL = process.env.GOOGLE_API_URL || '';
const GOOGLE_API_TOKEN = process.env.GOOGLE_API_TOKEN || '';
const USER_NAME = process.env.USER_NAME || 'Héctor';
const EXPECTED_SKILL_ID =
  process.env.ALEXA_SKILL_ID || 'amzn1.ask.skill.051006d6-25c0-4b65-b966-26e66933550f';

const MAX_TIMESTAMP_DRIFT_MS = 150 * 1000;

function buildSpeechResponse({ text, repromptText, directives, shouldEndSession }) {
  const response = {};

  if (text) {
    response.outputSpeech = {
      type: 'PlainText',
      text
    };
  }

  if (repromptText) {
    response.reprompt = {
      outputSpeech: {
        type: 'PlainText',
        text: repromptText
      }
    };
  }

  if (Array.isArray(directives) && directives.length > 0) {
    response.directives = directives;
  }

  if (typeof shouldEndSession === 'boolean') {
    response.shouldEndSession = shouldEndSession;
  }

  return {
    version: '1.0',
    response
  };
}

function handleAlexaEnvelope(envelope) {
  const request = envelope.request || {};
  const requestType = request.type;
  const supportedInterfaces =
    envelope.context &&
    envelope.context.System &&
    envelope.context.System.device &&
    envelope.context.System.device.supportedInterfaces
      ? envelope.context.System.device.supportedInterfaces
      : {};
  const supportsHtml = Boolean(supportedInterfaces['Alexa.Presentation.HTML']);
  const supportsApl = Boolean(supportedInterfaces['Alexa.Presentation.APL']);

  console.log('[alexa]', JSON.stringify({
    requestType,
    interfaces: Object.keys(supportedInterfaces)
  }));

  if (requestType === 'LaunchRequest') {
    if (!supportsHtml) {
      const text = supportsApl
        ? 'Tu Echo Show no admite pantalla web HTML, solo pantallas APL. Avisa para activar el modo APL.'
        : 'Este dispositivo no tiene activada la pantalla web. Ábrelo desde tu Echo Show y asegúrate de activar Alexa Web API for Games.';
      return buildSpeechResponse({
        text,
        shouldEndSession: true
      });
    }

    return buildSpeechResponse({
      text: 'Abriendo tu panel.',
      directives: [
        {
          type: 'Alexa.Presentation.HTML.Start',
          data: {
            userName: USER_NAME,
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
        }
      ]
    });
  }

  if (requestType === 'IntentRequest') {
    const intentName = request.intent && request.intent.name;

    if (intentName === 'RefreshIntent') {
      if (!supportsHtml) {
        return buildSpeechResponse({
          text: 'No tengo el panel abierto en pantalla.'
        });
      }

      return buildSpeechResponse({
        text: 'Actualizando los datos.',
        directives: [
          {
            type: 'Alexa.Presentation.HTML.HandleMessage',
            message: {
              action: 'refresh'
            }
          }
        ]
      });
    }

    if (intentName === 'AMAZON.HelpIntent') {
      return buildSpeechResponse({
        text:
          'Puedes tocar las tareas o la lista de la compra en la pantalla, ' +
          'o decir actualiza para recargar los datos.',
        repromptText: 'Di actualiza o toca la pantalla para interactuar.',
        shouldEndSession: false
      });
    }

    if (
      intentName === 'AMAZON.CancelIntent' ||
      intentName === 'AMAZON.StopIntent' ||
      intentName === 'AMAZON.NavigateHomeIntent'
    ) {
      return buildSpeechResponse({
        text: 'Hasta luego.',
        shouldEndSession: true
      });
    }

    return buildSpeechResponse({
      text: 'No te he entendido. Puedes decir actualiza para recargar el panel.',
      shouldEndSession: false
    });
  }

  if (requestType === 'Alexa.Presentation.HTML.Message' || requestType === 'SessionEndedRequest') {
    return buildSpeechResponse({});
  }

  return buildSpeechResponse({
    text: 'No he podido procesar esa petición.',
    shouldEndSession: false
  });
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'echo-show-dashboard-alexa'
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Missing request body' });
  }

  const applicationId =
    (body.session && body.session.application && body.session.application.applicationId) ||
    (body.context &&
      body.context.System &&
      body.context.System.application &&
      body.context.System.application.applicationId) ||
    '';

  if (applicationId !== EXPECTED_SKILL_ID) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (body.request && body.request.timestamp) {
    const reqTimeMs = Date.parse(body.request.timestamp);
    if (!Number.isFinite(reqTimeMs) || Math.abs(Date.now() - reqTimeMs) > MAX_TIMESTAMP_DRIFT_MS) {
      return res.status(400).json({ error: 'Expired request timestamp' });
    }
  }

  const payload = handleAlexaEnvelope(body);
  return res.status(200).json(payload);
};
