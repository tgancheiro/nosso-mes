# Nosso Mês — roteiro de programação

*O dinheiro da casa organizado, sem complicação.*

## 1. O que o aplicativo é

Um aplicativo instalado no celular dos dois e no computador, com os dados guardados na nuvem (Supabase) e sincronizados entre os aparelhos. Não se conecta a banco: tudo é informado por vocês, por toque ou por voz, e o aplicativo concilia entradas e saídas.

Princípios de uso no celular:

- Botões grandes, uma ação por tela, nada de tabela para editar.
- Todo número do painel é clicável e abre a lista detalhada por trás dele.
- Lançar um gasto leva um toque e uma frase falada.

## 2. Tecnologia

| Peça | Escolha | Papel |
| --- | --- | --- |
| Telas | React + TypeScript (Vite) | O aplicativo em si |
| Instalação | PWA | Ícone no celular e no computador, sem loja |
| Dados e login | Supabase (projeto `nosso-mes`, São Paulo) | Banco, contas de acesso, sincronização |
| Publicação | GitHub Pages | Endereço https de onde os aparelhos instalam |
| Voz | Reconhecimento de fala do navegador (pt-BR) | Transforma a fala em texto |

## 3. Como os dados são organizados

| Tabela | O que guarda |
| --- | --- |
| `casas` | A casa (o orçamento compartilhado) |
| `membros` | Quem participa da casa: você e ela, cada um com seu login |
| `pessoas` | Credores e devedores (fulano, posto, escola, banco) |
| `categorias` | Mercado, gasolina, luz, salário etc. |
| `lancamentos` | Cada entrada ou saída: tipo, pessoa, categoria, valor total, vencimento, observação |
| `pagamentos` | Cada valor efetivamente pago ou recebido de um lançamento, com data e observação |
| `caixinhas` | Projetos pessoais: guardar dinheiro ou abater uma dívida |
| `aportes` | Cada depósito numa caixinha ou cada balão numa dívida |
| `saldos` | Saldo informado manualmente, com data |

A separação entre `lancamentos` e `pagamentos` resolve três pedidos de uma vez:

- **Pagamento parcial.** Fulano deve R$ 500 e pagou R$ 250: o lançamento vale 500 e tem um pagamento de 250. A tela mostra **500** grande e 250 menor, em outra cor, com "falta 250".
- **Contas em atraso.** Nada "some" na virada do mês. Um lançamento com saldo em aberto e vencimento passado fica em "Em atraso" até ser quitado, seja a receber ou a pagar.
- **Conciliação.** Saldo informado + pagamentos recebidos − pagamentos feitos = saldo esperado. Quando vocês informarem um novo saldo, o aplicativo mostra a diferença.

## 4. Telas

1. **Início (painel).** Saldo do mês, entradas, saídas e os blocos clicáveis: pagas no mês, vencidas, a vencer, vencendo nos próximos 7 dias, a receber em atraso.
2. **Lançar.** Botão grande de microfone e dois botões: Entrada e Saída. Formulário curto com teclado numérico grande.
3. **Entradas** e **Saídas.** Listas simples em ordem cronológica: nome do devedor ou credor, valor e data. Toque num item abre o detalhe.
4. **Detalhe do lançamento.** Valor total, valor pago, quanto falta, histórico de pagamentos, observação, botão "Registrar pagamento".
5. **Projetos pessoais.** Caixinhas de poupança (meta por mês e meta total) e metas de quitação (saldo devedor da casa, balões já dados, quanto falta).
6. **Ajustes.** Categorias, pessoas, saldo, convite do cônjuge, backup.

## 5. Lançamento por voz

Fluxo: tocar no microfone, falar, conferir o cartão de confirmação, tocar em "Salvar".

Exemplo: "abastecimento no posto de gasolina, cinquenta reais" vira saída de R$ 50,00, categoria Gasolina, credor Posto, data de hoje.

Regras de interpretação:

- Valor: números falados ou por extenso ("cinquenta", "45 e 90", "mil e duzentos").
- Tipo: "gastei", "paguei", "comprei" indicam saída; "recebi", "entrou", "fulano me pagou" indicam entrada.
- Categoria: dicionário de palavras-chave (posto, gasolina, mercado, farmácia, luz), que aprende com as correções de vocês.
- Data: "hoje", "ontem", "dia 10", "vence dia 15".
- Pagamento parcial: "fulano pagou 250 dos 500" registra um pagamento no lançamento em aberto dele.

Nada é salvo sem a confirmação na tela, porque o reconhecimento de fala erra.

Limites conhecidos: a voz precisa de internet e funciona melhor no Chrome do Android; no iPhone o suporte do Safari é parcial e será testado na Fase 4.

## 6. Fases

### Fase 0 — Fundação (feito)

- Node.js instalado.
- Conta e projeto no Supabase criados.
- Pasta do projeto criada.

### Fase 1 — Base

- Projeto React criado e rodando no computador.
- Tabelas e regras de segurança no Supabase (cada casa só enxerga os próprios dados).
- Login por e-mail e senha, criação da casa e convite do cônjuge.
- **Pronto quando:** os dois entram com seus logins e veem a mesma casa.

### Fase 2 — Lançamentos

- Tela Lançar com botões grandes para entrada e saída.
- Cadastro de pessoas e categorias na hora, sem sair do formulário.
- Vencimento, observação e pagamento parcial.
- Listas de Entradas e Saídas em ordem cronológica.
- **Pronto quando:** dá para lançar "fulano deve 500", registrar 250 e ver 500 e 250 juntos, em tamanhos e cores diferentes.

### Fase 3 — Painel e relatórios

- Painel com pagas no mês, vencidas, a vencer, próximos 7 dias e a receber em atraso.
- Cada bloco abre o relatório detalhado correspondente.
- Saldo informado e conciliação.
- Navegação entre meses, com os atrasos do mês anterior sempre visíveis.
- **Pronto quando:** todo número do painel abre a lista que o explica.

### Fase 4 — Voz

- Botão de microfone, interpretação da frase e cartão de confirmação.
- Dicionário de categorias que aprende com as correções.
- Teste nos dois celulares.
- **Pronto quando:** "abastecimento no posto, 50 reais" vira o lançamento certo em dois toques.

### Fase 5 — Projetos pessoais

- Caixinhas com meta mensal e meta total, e barra de progresso.
- Meta de quitação da casa: saldo devedor, balões e quanto falta.
- Aportes aparecem como saída no mês, com vocês mesmos como credores.
- **Pronto quando:** dá para ver quanto foi guardado no mês contra a meta e quanto falta para quitar a casa.

### Fase 6 — Publicar e instalar

- Código no GitHub e aplicativo publicado no GitHub Pages.
- Instalação nos dois celulares e no computador, com ícone próprio.
- **Pronto quando:** um lançamento feito num celular aparece no outro.

### Fase 7 — Backup e acabamento

- Exportação dos dados em planilha e cópia de segurança (com opção de salvar no OneDrive).
- Lembretes de contas próximas do vencimento.
- Ajustes de visual e de uso depois de algumas semanas de teste real.

## 7. Decisões já tomadas

- Dados na nuvem, sem conexão com banco.
- Um login para cada um, uma casa compartilhada.
- Plano gratuito do Supabase e do GitHub: custo zero.
- Voz interpretada por regras, sem inteligência artificial paga. Se as regras não derem conta, a alternativa é usar IA na interpretação, o que tem custo por uso.

## 8. Dados do projeto

- Endereço do Supabase: `https://yjqhdczrgsvecbdaoars.supabase.co`
- A chave pública fica no arquivo de configuração do aplicativo. A senha do banco e a chave secreta nunca entram no código.
