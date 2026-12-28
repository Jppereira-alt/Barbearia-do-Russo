# Barbearia do Russo — versão funcional

## Requisitos
- Node.js 20 ou superior
- npm

## Instalação local
1. Copie `.env.example` para `.env`.
2. Gere um hash de senha forte: `node create-admin-hash.js "sua-senha-longa-e-unica"`.
3. Coloque o hash retornado em `ADMIN_PASSWORD_HASH` no `.env`; defina `ADMIN_USER`, um `SESSION_SECRET` aleatório com pelo menos 32 caracteres e `BASE_URL`.
4. Execute `npm install` e depois `npm start`.
5. Abra `http://localhost:3000`.
6. O painel privado fica em `/painel`. Não há link para ele no site público.

## Funcionamento
- Preços: corte com navalha R$ 30; sem navalha R$ 25; corte social R$ 10.
- Segunda a sábado: 08h–12h e 16h–20h.
- Domingo: configurado provisoriamente para 08h–12h, pois foi informado apenas “período da manhã”. Ajuste a função `slots()` em `server.js` caso o horário real seja diferente.
- Os horários são oferecidos em intervalos de 30 minutos e um horário só pode ser reservado uma vez.
- Após reservar, o cliente recebe um botão para enviar os detalhes ao WhatsApp (91) 98476-2385. A reserva não envia mensagem automaticamente nem substitui a confirmação humana do Russo.
- O painel permite listar reservas e alterar status para confirmado, concluído ou cancelado.

## Segurança incluída no código
- Helmet e cabeçalhos de segurança; CSP restritiva e remoção do cabeçalho X-Powered-By.
- Cookies de sessão HttpOnly, SameSite Strict e Secure em produção.
- Sessões persistidas em SQLite; senha do administrador armazenada somente como hash bcrypt.
- Limitação de requisições e de tentativas de login.
- Proteção CSRF por token em operações que alteram dados e validação de origem quando Origin está presente.
- Validação de entradas, limite de payload, consultas parametrizadas e restrição única de data/horário.
- Painel administrativo com autenticação no servidor, sem link público.

## Antes de publicar na internet
Este pacote é código-fonte pronto para configurar, não um serviço já hospedado. Para produção, publique atrás de HTTPS válido (por exemplo, proxy Nginx/Cloudflare), configure `NODE_ENV=production`, `BASE_URL` com a origem HTTPS exata, firewall/WAF, atualizações, monitoramento e backups automáticos externos dos arquivos `data.sqlite` e `sessions.sqlite`. Teste a restauração dos backups. Configure também um armazenamento de sessão compatível com múltiplas instâncias se escalar o serviço. Não envie `.env`, bancos de dados ou credenciais para repositório público. Não use credenciais de exemplo.

## Observações
- A localização foi indicada como Rua Ajax de Oliveira, Bengui, Belém–PA; o mapa abre uma busca pela rua/bairro, não representa um número de porta confirmado.
- Fotos e fontes externas usam Unsplash e Google Fonts/Maps; podem ser substituídas por fotos reais autorizadas da barbearia.
- A versão 01 é uma apresentação visual sem agendamento funcional. A versão 02 inclui backend e agendamento.
