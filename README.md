# MethaPrompt

Um aplicativo desktop local para organizar prompts e inseri-los rapidamente em outros programas. A bolinha fica sobre as janelas; arraste-a para mudar de posição e clique para abrir a biblioteca. Os dados permanecem no computador, em SQLite.

## Requisitos

- Windows 10 ou 11 de 64 bits.
- Node.js 22.12 ou superior, npm e .NET Framework 4.x para desenvolver ou gerar o aplicativo no Windows.
- A instalação das dependências e a geração inicial da versão desktop exigem acesso à internet. Depois disso, o aplicativo funciona offline.

## Instalar e executar

No terminal, dentro da pasta do projeto:

```powershell
npm install
npm start
```

A bolinha aparece perto do canto superior direito da tela. Clique para abrir o painel, crie um tema e adicione prompts. A pesquisa procura no título e no conteúdo de todos os temas. Clique no nome de um prompt para copiá-lo e tentar colá-lo na última janela ativa. Os botões ao lado permitem editar e excluir; excluir um tema também exclui seus prompts. Ao fechar o painel, o aplicativo continua em segundo plano e seu ícone permanece na barra de tarefas; clique no ícone para reabrir o painel. O botão de energia no painel encerra o aplicativo.

## Gerar versão desktop

```powershell
npm run dist
```

O executável portátil será criado em `dist`. Ele pode ser aberto diretamente, sem manter o terminal aberto. Para gerar um instalador do Windows, execute `npm run dist:installer`; o arquivo `MethaPrompt-Setup-1.0.1.exe` também será criado em `dist`. A geração usa temporariamente o electron-builder `27.0.0-alpha.17` e uma substituição do `tar` para corrigir avisos de segurança nas dependências; substitua a versão alfa quando houver uma versão estável corrigida. Os dados ficam no perfil do usuário, em `%APPDATA%\MethaPrompt\methaprompt.sqlite`, separados do executável.

## Inserção automática

O MethaPrompt tenta restaurar a última janela ativa e enviar `Ctrl+V` no Windows. Antes de abrir o painel pela bolinha ou pela barra de tarefas, selecione o campo ou posicione o cursor no aplicativo de destino. O aplicativo acompanha as mudanças de janela ativa para tentar restaurar o destino, sem ler o conteúdo da janela. O Windows pode bloquear a restauração de foco, por exemplo entre aplicativos com níveis de privilégio diferentes; nesse caso, o conteúdo continua na área de transferência e o aplicativo avisa para colá-lo manualmente. Alguns terminais usam outro atalho para colar, como `Ctrl+Shift+V`, e podem exigir colagem manual. A área de transferência é substituída pelo prompt selecionado. A inserção depende de o aplicativo de destino aceitar `Ctrl+V`; não é possível confirmar que ele aceitou o texto.

A implementação de inserção automática é específica para Windows. Em outros sistemas, o conteúdo é copiado e uma mensagem orienta a colagem manual; a geração portátil configurada também é para Windows.
