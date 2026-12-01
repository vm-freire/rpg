# Lâmina & Dado

RPG de mesa digital em que o Claude é o Mestre. O grupo conversa sobre o tema, cria as fichas e joga uma história que o Mestre narra, enquanto rola os dados e desenha o mundo durante a partida.

## Como jogar

O jogo roda como um **Artifact** no Claude (claude.ai ou app), porque usa capacidades que só existem lá:

| Capacidade | Para quê |
|---|---|
| `sample` | O Mestre (narração, regras, NPCs, enigmas) e o Ateliê (desenha mapas e sprites) |
| `tts` | Narrador por voz em português, com uma voz diferente para cada NPC |
| `dictation` | Falar a ação em vez de escrever |
| `db` + `user` | Campanhas salvas por jogador e a biblioteca de cenários e criaturas do Ateliê |

Fora do Claude, a página abre e mostra as campanhas salvas no navegador, mas o Mestre não responde.

## O que tem

- **Visão de cima, estilo 16-bit.** Mapas gerados a partir de uma "receita": bioma, rios, lagos, caminhos, casas, paredes, árvores, objetos animados (portal, fogueira, tochas, cristais, runas, alavancas), clima, escuridão com luz dinâmica, grama e flores ao vento, sombras de nuvens.
- **Personagens vivos.** Respiram, andam, entram em cena caminhando, atacam, desviam e caem; há projéteis, faíscas, cura e números de dano.
- **Ateliê em segundo plano.** O Mestre antecipa os próximos lugares e criaturas, e o Claude vai desenhando enquanto vocês jogam. Tudo fica numa biblioteca reaproveitada entre campanhas. A fila para quando o jogo é fechado.
- **Grupo de 1 a 5 heróis** na mesma tela, cada um com ficha, retrato gerado e a sua vez. O grupo pode se separar (um na aldeia, outro na caverna), e a câmera segue quem está agindo. O Mestre separa o que o jogador sabe do que o personagem sabe.
- **Fichas** criadas conversando com o Mestre (ele explica raças, classes e atributos com exemplos) ou de forma automática (dados rolados e o Mestre inventa o resto). A ficha rústica de pergaminho tem a tela de subir de nível: pontos de atributo, rolagem de vida e escolha de talento.
- **Dados de verdade.** d2, d4, d6, d8, d10, d12, d20 e d100, animados e com som. Cada rolagem explica o modificador, a CD ou CA e o mínimo que precisa tirar. 20 natural é crítico. 1 natural é falha, e pode acertar um aliado.
- **Enigmas** num cartão com pistas, tarefas para dividir entre os heróis, tentativas e pedido de pista. Há o modo "turma escolar", com linguagem de escola e enigmas de lógica e matérias.
- **Lojas**, inventário, poções, ouro, XP e condições.
- **Legendas.** Com o narrador ligado, avançam junto com a voz. No modo só legenda, avançam quando você clicar ou apertar Enter.
- **Várias campanhas salvas.** Dá para continuar uma ou encerrar e apagar para liberar espaço.

## Estrutura

```
index.html      página, layout e estilos (ficha rústica, cartão de enigma)
js/sprites.js   sprites em pixel art + registro dos sprites gerados pelo Ateliê
js/scene.js     motor de visão de cima: gerador de mapas, animações, luz, clima
js/dice.js      notação de dados (2d6+3, 4d6kh3) e bandeja animada
js/audio.js     efeitos sonoros sintetizados (Web Audio)
js/rules.js     sistema "Lâmina & Dado": raças, classes, talentos, níveis, itens
js/gm.js        prompts do Mestre e do Ateliê, protocolo JSON
js/game.js      fluxo de turnos, efeitos, legendas, voz, ficha, loja, enigmas, saves
```

## Próximos passos possíveis

- Multijogador online, com cada amigo no próprio aparelho (capacidade `room`).
- Narração com vozes da ElevenLabs (exige um conector ou uma versão local com servidor, porque o Artifact não chama APIs externas direto).
- Música ambiente por bioma.
