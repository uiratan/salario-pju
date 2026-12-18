# Salário PJU

Simulador salarial das carreiras de Técnico e Analista Judiciário do Poder Judiciário da União (Lei 11.416/2006), comparando a permanência como TJTI com a posse em AJTI.

## Uso

Online: <https://uiratan.github.io/salario-pju/>

Localmente: abra `simulador/index.html` no navegador. Não precisa de build nem de servidor. Os gráficos usam Chart.js via CDN.

Para rodar os testes, que reproduzem contracheques reais (mensal, 13º e férias):

```
node simulador/teste.js
```

## Conteúdo

- `simulador/`: app web com folha mensal, 13º, férias, cenários de reajuste e ganho acumulado.
  - `regras.js`: tabelas e parâmetros legais.
  - `calc.js`: cálculo das folhas.
  - `simular.js`: linha do tempo mensal.
- `levantamento-pju.md`: levantamento de remuneração, progressão, AQ e descontos, com fontes.
- `contracheque.py`: primeira versão do cálculo da folha mensal, em Python.
