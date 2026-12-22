# Slinky Hibernate (Brave)

Slinky Hibernate é uma extensão simples e privada para gerenciar e hibernar abas do Brave e economizar memória RAM.
Feita só para uso pessoal — não coleta nada, não tem servidor, não pede login.

Repositório: [github.com/AlessandroCoranFilho123/slinky-hibernate](https://github.com/AlessandroCoranFilho123/slinky-hibernate)

![Popup do Slinky Hibernate com a lista de abas](assets/popup.png)

## O que ela faz

- Lista todas as abas de todas as janelas do Brave (com favicon, título e domínio).
- **Hibernar** descarrega uma aba individualmente (`chrome.tabs.discard`): a aba sai da RAM e
  recarrega sozinha quando você clica nela.
- **Hibernar outras**: hiberna tudo de uma vez, exceto a ativa de cada janela e as que tocam áudio.
- Clicar no título abre a aba (e recarrega, se estiver hibernada).
- Filtro por título ou URL.
- Feedback em cada ação (quantas hibernou ou por que falhou).
- A lista se atualiza sozinha quando as abas mudam.
- Favicons lidos pela API interna `_favicon` (cache do navegador) — o popup
  não faz nenhuma requisição externa.

## Privacidade

A extensão não faz requisições de rede: não há background, não há servidor,
e os favicons vêm do cache local do Brave via API `_favicon`.

## Limitação do Brave/Chromium

A aba **visível no momento não pode ser hibernada** (o `chrome.tabs.discard`
rejeita a aba ativa — é uma restrição do navegador, não da extensão). Ela só
libera a RAM quando você troca de aba. A extensão não oferece hibernar em lote
abas tocando áudio. URLs do sistema (`brave://`, `chrome://`…)
são ignoradas.

## Como instalar (modo desenvolvedor)

1. Abra `brave://extensions`
2. Ative o **Modo do desenvolvedor** (canto superior direito)
3. Clique em **Carregar sem compactação**
4. Selecione esta pasta

## Como usar

Clique no ícone da extensão na barra do Brave e use os botões da lista.

## Site

A landing page fica em [`site/index.html`](site/index.html) (pode ser aberta direto no navegador).
Publicação no GitHub Pages pelo workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
(Settings → Pages → Source: GitHub Actions).

## Estrutura

| Arquivo | Função |
|---|---|
| `manifest.json` | Manifest V3, permissões mínimas (`tabs` + `favicon`) |
| `popup.html/css/js` | Interface e lógica (roda só no popup, sem background) |
| `fonts/` | DM Sans variável usada no popup, mais a licença OFL |
| `site/index.html` + `site/styles.css` | Landing page do projeto |
| `site/assets/` | Ícone, fonte e licença OFL usados pela landing page |
| `assets/popup.png` | Screenshot do popup usado no README |
| `.github/workflows/pages.yml` | Publica `site/` no GitHub Pages |
| `icon*.png` / `icon.svg` | Ícones da extensão (PNG 16/32/48/128 gerados a partir do SVG) |

## Créditos

Fonte [DM Sans](https://github.com/googlefonts/dm-fonts) © The DM Sans Project Authors,
licenciada sob a SIL Open Font License 1.1 (`fonts/OFL.txt`, também incluída em
`site/assets/fonts/OFL.txt`).