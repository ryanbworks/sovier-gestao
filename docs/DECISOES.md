# Decisões do projeto

O que foi decidido e por quê. O código das regras está em [src/dominio](../src/dominio).

## Dinheiro e estoque

- **Preço e dinheiro em centavos inteiros.** Evita erro de arredondamento.
- **A quantidade de cada variante só muda junto com um registro em `movimentos`**, na mesma transação. O histórico sempre explica o saldo.
- **O banco recusa saldo negativo.** Duas pessoas não vendem a mesma última peça.
- **Repetir um envio não conta duas vezes.** Cada registro leva um número próprio. Se a internet cair e a pessoa tentar de novo, o sistema reconhece.
- **Desfazer cria o registro contrário.** O original continua no histórico.
- **Contagem confere o saldo.** Se alguém mexeu na peça durante a contagem, o sistema avisa em vez de sobrescrever.
- **Nada é apagado.** Produto sai de linha e pode voltar.
- **Código de barras próprio (EAN-13, começando com 2).** É a faixa reservada para uso interno de lojas, então não bate com código de fabricante.

## Venda e caixa

- **A venda acontece inteira ou não acontece.** Estoque, pagamento e caixa mudam juntos. O servidor refaz a conta e para se um preço mudou no meio.
- **A venda guarda o preço e o custo do dia.** Mudar o cadastro depois não muda o passado.
- **Só um caixa aberto por vez, e só se vende com ele aberto.** O fechamento compara o contado com o esperado e guarda a diferença.
- **Troco só sai de dinheiro.** O caixa registra o valor da venda, já sem o troco.
- **Venda registrada por engano pode ser desfeita enquanto o caixa dela está aberto.** Depois disso, só pela troca e devolução.

## Troca, devolução e pedidos

- **A loja devolve sempre em Pix**, qualquer que tenha sido o pagamento. Não há vale-troca. O dinheiro da gaveta não muda, e o sistema não faz o Pix: ele diz o valor e registra.
- **A peça devolvida vale o que a cliente pagou**, já com o desconto dividido entre as peças. O frete só volta quando o pedido é cancelado antes do envio.
- **Peça com defeito não volta para o estoque.**
- **O pedido tem o mesmo número da venda.** Só se cancela antes de enviar; depois, é devolução.

## Relatórios e MEI

- **Faturamento é o que foi vendido menos o que foi devolvido**, no dia em que cada coisa aconteceu. A comparação com o mês anterior vai só até o mesmo dia.
- **O limite do MEI conta o faturamento do ano mais as vendas por fora**, que a loja anota mês a mês. O teto de cada ano está em `src/dominio/mei.ts`, pela Lei Complementar 238/2026: R$ 81 mil em 2026, R$ 110 mil em 2027 e R$ 140 mil a partir de 2028.
- **A previsão do ano usa a média dos meses fechados** e só aparece depois de dois. Antes disso, o aviso vem aos 80% do teto.

## Acesso e segurança

- **Cada pessoa cria a própria senha e o próprio PIN.** Quem cadastra só diz o nome e o e-mail e manda um link, que vale 3 dias e funciona uma vez. Resetar o acesso derruba a pessoa na hora e gera outro link.
- **A primeira pessoa do sistema também entra por link.** O endereço é aberto na internet, então um sistema vazio não deixa qualquer visitante se cadastrar. O link morre quando existe alguém.
- **PIN só funciona em aparelho conhecido.** A primeira entrada em cada aparelho é com e-mail e senha. Cinco PINs errados bloqueiam o PIN naquele aparelho até entrar com a senha.
- **Mexer no acesso de alguém pede o PIN de quem está mexendo.** Tirar o acesso derruba a pessoa na hora, e o histórico dela fica.
- **Ataque não tranca a loja.** O limite de senhas erradas vale por e-mail e só para aparelho desconhecido. Os ataques testados viraram testes fixos (`testes/vendas`, `fotos`, `acesso` e `telas/seguranca`).
- **Código de 6 números é opcional e de cada pessoa.** Só aparece em aparelho novo. Quem perder o celular pede para a outra pessoa desligar.
- **Tela parada por 10 minutos pede o PIN** e mantém a venda pela metade.

## Operação

- **Dados fora do código.** Banco e fotos ficam na pasta `dados/`, que não vai para o GitHub.
- **O servidor começa vazio.** As peças e os acessos de exemplo nunca entram no sistema da loja.
- **O backup é conferido todo dia.** O servidor restaura a cópia sozinho e compara com o sistema.
- **Atualizar o sistema não atrapalha quem está vendendo.** A venda pela metade e a recém-concluída ficam guardadas na aba do navegador até ela sair da tela ou trocar de pessoa.
- **A loja busca a atualização; ninguém entra na máquina dela.** A cada 10 minutos ela pergunta ao GitHub se há versão nova. Funciona em qualquer máquina Linux com internet, sem abrir porta nenhuma.
- **Só entra versão assinada.** O repositório é público e a máquina roda o que baixa. A chave que assina fica só com quem lança, então invadir o GitHub não basta para chegar na loja.
- **A troca espera a loja parar.** A versão é montada com o sistema no ar e só entra depois de 15 minutos sem ninguém usar, ou quando alguém pede em Configurações.
- **Versão com defeito não derruba a loja.** Se a nova não abrir, a anterior volta sozinha, com o banco e os serviços como estavam, e a mesma versão não é tentada de novo.
- **O leitor da câmera fica no próprio sistema**, sem depender de site de fora. No celular, a câmera só abre em endereço https.
- **Foto original guardada**; as telas usam cópias menores em WebP.
