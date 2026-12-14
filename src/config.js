// Chave pública (publishable/anon): pode ficar no navegador. O acesso ao banco
// passa apenas pelas funcoes RPC, nunca direto nas tabelas.
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://tkrqgyeibllvanudwzjq.supabase.co';

export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRrcnFneWVpYmxsdmFudWR3empxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMDI1MTIsImV4cCI6MjExMjc3ODUxMn0.-jazHhiTD_cVw8GwfM8XFw2JDgxySZEUgY-wbtJJVIQ';

export const MODES = {
  surv: {
    nome: 'Sobrevivência',
    curto: 'Ondas',
    desc: 'Ondas infinitas. A cada 5 ondas vem um chefe e você escolhe um upgrade.',
  },
  time: {
    nome: 'Contra o relógio',
    curto: 'Tempo',
    desc: '2 minutos para derrubar o máximo de inimigos. Tiro na cabeça dá +3s.',
  },
  zone: {
    nome: 'Capturar a zona',
    curto: 'Zona',
    desc: 'Fique na zona marcada para somar pontos e chegue a 100.',
  },
};
