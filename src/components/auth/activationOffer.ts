export const ACTIVATION_START = Date.parse('2026-12-11T00:00:00-03:00');
export const ACTIVATION_END = Date.parse('2026-12-12T00:00:00-03:00');
export const ACTIVATION_SEEN = 'atr:activation-2026-12-11:adega';
export const ACTIVATION_WHATSAPP = 'https://wa.me/5511939026928?text=' + encodeURIComponent(
  'Olá! Quero solicitar a ativação do Adega Pro na campanha de 11/12: 30 dias grátis e R$ 29,90 no 60º dia. Podem confirmar a vaga e as condições?',
);
export const isActivationOpen = (now = Date.now()) => now >= ACTIVATION_START && now < ACTIVATION_END;
