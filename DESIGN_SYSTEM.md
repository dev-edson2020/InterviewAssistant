# Interview Assistant — Design System

## Direção visual

Interface mobile-first com aparência de aplicativo nativo: fundo escuro, superfícies azul-acinzentadas, violeta para ações e foco, textos claros, cantos arredondados e sombras discretas. Ícones de tecnologia mantêm suas marcas oficiais; os demais seguem uma linguagem vetorial linear.

## Paleta oficial

| Token SCSS / CSS                           | Valor     | Uso                                |
| ------------------------------------------ | --------- | ---------------------------------- |
| `$color-background` / `--color-background` | `#080D19` | Fundo global                       |
| `$color-surface` / `--color-surface`       | `#151E2E` | Superfícies, formulários e painéis |
| `$color-card` / `--color-card`             | `#151E2E` | Cards e controles secundários      |
| `$color-primary` / `--color-primary`       | `#643BFF` | Ação principal, seleção e foco     |
| `$color-text` / `--color-text`             | `#FFFFFF` | Texto principal e títulos          |
| `$color-text-muted` / `--color-text-muted` | `#A9B4CC` | Texto auxiliar, dicas e legendas   |
| `$color-success` / `--color-success`       | `#22C55E` | Confirmações e estado bem-sucedido |
| `$color-error` / `--color-error`           | `#F43F5E` | Erros e validações inválidas       |

As cores de personalização são azul `#2979FF`, violeta `#7C3AED`, magenta `#E91E63`, laranja `#FF5722`, âmbar `#FFB300`, verde `#22C55E`, turquesa `#00C9A7`, ciano `#00B8F0`, vermelho `#F43F5E` e roxo `#D946EF`. Cards usam essas cores em bordas e ícones sobre superfícies escuras tonalizadas.

Os tokens estão em `src/styles/_tokens.scss` e são expostos como propriedades CSS em `:root`. Em novos estilos, use os tokens SCSS com `@use 'styles/tokens' as tokens` ou as propriedades CSS `var(--...)`; não repita valores de cor diretamente.

`$content-reading-width` (`72ch`) é o limite para formulários e textos longos. A marca horizontal usa o mesmo símbolo de microfone sobre fundo transparente; o ícone quadrado de instalação mantém o enquadramento próprio de um app icon.

## Tipografia

Inter é a família preferencial. As alternativas locais são `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, Roboto e Arial; a aplicação não carrega uma fonte remota e continua funcionando sem Inter instalado. Use pesos regulares para texto, semibold para ações e títulos.

| Papel                          | Token                                                |
| ------------------------------ | ---------------------------------------------------- |
| Auxiliar / legenda             | `$font-size-xs` — 12 px                              |
| Texto pequeno / botão compacto | `$font-size-sm` — 14 px                              |
| Texto padrão e controle        | `$font-size-md` — 16 px                              |
| Texto de destaque              | `$font-size-lg` — 18 px                              |
| Título de card / seção curta   | `$font-size-xl` — 20 px                              |
| Título de seção                | `$font-size-2xl` — 24 px                             |
| Título principal               | `$font-size-3xl` — 30 px ou `$font-size-4xl` — 36 px |

Títulos usam altura de linha compacta; parágrafos usam altura normal ou relaxada. O título principal pode usar `clamp()` para reduzir de forma fluida em telas estreitas.

## Espaçamento, bordas e sombras

Use a escala de 4 px: `space-1` (4), `space-2` (8), `space-3` (12), `space-4` (16), `space-5` (20), `space-6` (24), `space-8` (32), `space-10` (40), `space-12` (48) e `space-16` (64). `space-0` é zero. Prefira múltiplos desta escala para padding, gaps e margens.

Raios disponíveis: `radius-sm` (8 px), `radius-md` (12 px), `radius-lg` (16 px), `radius-xl` (20 px) e `radius-pill`. Cards usam normalmente `radius-lg`; controles usam `radius-md`; diálogos podem usar `radius-xl`.

Use `shadow-card` para elevação discreta e `shadow-raised` para menus, modais ou superfícies sobrepostas. `shadow-focus` é reservado à indicação de foco.

## Padrões de componentes

- **Botão principal:** ciano sólido, texto escuro, peso semibold e altura mínima de 48 px. Uma ação principal por contexto.
- **Botão secundário:** fundo de card, borda sutil e texto claro. A variante de ícone deve manter área de toque de 48 × 48 px e rótulo acessível quando necessário.
- **Estados de botão:** `:focus-visible` exibe anel ciano; ativo usa compressão sutil; desabilitado usa opacidade reduzida e cursor bloqueado. Não comunicar estado somente por cor.
- **Cards:** fundo `color-card`, borda sutil, raio grande e sombra discreta. Cards selecionados recebem borda ciano e indicação adicional (`aria-selected` ou marcador visual). Card clicável deve ser elemento semântico com foco visível.
- **Campos:** label sempre visível, fundo de superfície, altura mínima de 48 px e placeholder secundário. Erros devem incluir mensagem textual e `aria-invalid`, não apenas borda vermelha.
- **Cabeçalhos:** hierarquia clara entre título, contexto secundário e ação. Manter alinhamento e espaçamento previsíveis; evitar enfeites que prejudiquem o foco no conteúdo.
- **Player de áudio:** futura barra persistente sobre o conteúdo, superfície `color-surface`, separador/borda superior, controles com áreas de toque de 48 px e espaço inferior para safe area. Esta etapa define somente o padrão visual.
- **Indicador de reprodução:** usar ciano, forma simples e rótulo ou estado semântico equivalente. O estado parado também deve ser distinguível sem depender de animação.
- **Mensagens:** sucesso usa `color-success`; erro usa `color-error`. Sempre acompanhe a cor com texto ou ícone acessível.
- **Modais:** backdrop escuro, painel de largura limitada, rolagem interna quando necessário e foco gerenciado quando a funcionalidade for implementada.
- **Menus:** superfície elevada, itens com área mínima de 48 px e indicação clara de hover, foco e item atual.
- **Ícones:** traço linear consistente inspirado no Lucide, dimensões alinhadas à escala do texto e rótulos acessíveis em botões sem texto. Não misturar ícones preenchidos com ícones lineares sem motivo de estado.

As classes base `.button`, `.card`, `.field`, `.status-message`, `.audio-player`, `.modal`, `.menu` e `.playback-indicator` estão em `src/styles/_components.scss`. Elas fornecem estilo e estados visuais, não comportamento de aplicação.

## Responsividade e Android

- Construir primeiro para viewport estreita e expandir o layout a partir dos breakpoints tablet (48 rem) e desktop (64 rem).
- Respeitar `safe-area-inset-*` em layouts persistentes e conteúdo junto às bordas do dispositivo.
- Alvos de toque têm pelo menos 48 × 48 px. Não depender de hover; manter estados de foco e pressionado.
- Usar texto de 16 px como padrão de controle, contraste suficiente e quebra de linha que não corte títulos ou ações.
- Evitar largura fixa em conteúdo. Usar `max-inline-size` para limitar linhas em telas grandes e permitir que cards reorganizem a grade conforme o espaço.
- O documento restringe overflow horizontal e suporta alturas dinâmicas de viewport (`100dvh`). Verificar conteúdo longo, teclado virtual e rotação quando cada tela for construída.
- Respeitar `prefers-reduced-motion` e não usar transição como única forma de indicar estado.

## Regras de uso

1. Consumir tokens centralizados; não criar paletas locais ou valores duplicados.
2. Preferir propriedades lógicas (`inline`, `block`, `margin-inline`) para suportar diferentes orientações.
3. Manter foco de teclado visível e contraste entre fundo, texto e estado.
4. Usar semântica HTML e atributos ARIA apenas para complementar semântica ausente.
5. Manter componentes focados e reutilizar os padrões em vez de criar variações quase idênticas.
6. Animações devem ser breves, funcionais e respeitar movimento reduzido.
7. Esta etapa fornece a fundação visual; não implementa telas, reprodução, armazenamento ou lógica de negócio.
