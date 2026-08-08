# SUS

Party game multiplayer em tempo real onde os jogadores tentam descobrir quem é o impostor da rodada através de blefe e votação pelo celular.

[Ver no ar](https://sus-wine.vercel.app/) · [Estudo de caso](https://luantaraschi.dev/projeto-sus.html)

![SUS Jogo do Impostor](docs/sus.webp)

## Como funciona

O jogo organiza partidas em tempo real utilizando o backend reativo do Convex. A sala distribui a informação secreta da rodada para cada participante enquanto oculta a resposta do impostor.

Existem três modos de jogo disponíveis na aplicação: no Modo Palavra, todos recebem o mesmo termo e o impostor fica sem nada; no Modo Pergunta, os jogadores respondem a um questionamento enquanto o impostor recebe uma pergunta sutilmente diferente; e no Modo Local, a locação secreta é compartilhada apenas com o grupo.

A interface foi construída com Next.js, Tailwind CSS e Framer Motion, priorizando a entrada rápida sem necessidade de criar conta e com navegação fluida em dispositivos móveis.

## Rodar local

A aplicação vive dentro do diretório `sus/`:

```bash
cd sus
npm install
npx convex dev
npm run dev
```

## Estado

A aplicação está publicada e funcional em produção. O build local via `npm run build` exige a variável de ambiente `CONVEX_DEPLOYMENT` configurada para validar o esquema do Convex. O projeto não declara suíte de testes automatizados.

## Licença

Este projeto é de uso pessoal. Todos os direitos reservados.
