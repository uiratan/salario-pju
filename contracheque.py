"""Calcula o contracheque de servidor do PJU (Lei 11.416/2006) com parâmetros de 2026."""
import math
from decimal import ROUND_HALF_UP, Decimal

# Portaria Interministerial MPS/MF nº 13/2026
SALARIO_MINIMO = 1621.00
TETO_RGPS = 8475.55
FAIXAS_RPPS = [  # (limite superior, alíquota) - Anexo III
    (1621.00, 0.075),
    (2902.84, 0.09),
    (4354.27, 0.12),
    (8475.55, 0.14),
    (14514.30, 0.145),
    (29028.57, 0.165),
    (56605.73, 0.19),
    (math.inf, 0.22),
]

# Receita Federal - tributação de 2026 (Leis 15.191/2025 e 15.270/2025)
FAIXAS_IR = [  # (limite superior, alíquota, parcela a deduzir)
    (2428.80, 0.0, 0.0),
    (2826.65, 0.075, 182.16),
    (3751.05, 0.15, 394.16),
    (4664.68, 0.225, 675.49),
    (math.inf, 0.275, 908.73),
]
DEDUCAO_DEPENDENTE = 189.59
DESCONTO_SIMPLIFICADO = 607.20

# Lei 15.292/2025 e Lei 15.293/2025 (valores a partir de 07/2026)
CJ1 = 11870.00
VR = 0.065 * CJ1
AUXILIO_ALIMENTACAO = 1860.51


def arred(valor):
    return float(Decimal(str(round(valor, 6))).quantize(Decimal("0.01"), ROUND_HALF_UP))


def truncar(valor):
    return math.floor(valor * 100 + 1e-9) / 100


def rpps(base, teto_rgps=True):
    """Contribuição progressiva por faixa, truncando cada faixa como a folha do PJU."""
    if teto_rgps:
        base = min(base, TETO_RGPS)
    total, piso = 0.0, 0.0
    for limite, aliquota in FAIXAS_RPPS:
        if base <= piso:
            break
        total += truncar((min(base, limite) - piso) * aliquota)
        piso = limite
    return arred(total)


def redutor_ir(rendimento_tributavel, imposto):
    if rendimento_tributavel <= 5000.00:
        return imposto
    if rendimento_tributavel <= 7350.00:
        return max(0.0, 978.62 - 0.133145 * rendimento_tributavel)
    return 0.0


def imposto_renda(rendimento_tributavel, deducoes_legais):
    base = rendimento_tributavel - max(deducoes_legais, DESCONTO_SIMPLIFICADO)
    for limite, aliquota, deducao in FAIXAS_IR:
        if base <= limite:
            imposto = max(0.0, base * aliquota - deducao)
            break
    imposto -= redutor_ir(rendimento_tributavel, imposto)
    return arred(max(0.0, imposto))


def contracheque(vb, mult_aq_titulo=0.0, mult_aq_treinamento=0.0, funpresp_aliquota=0.085,
                 dependentes=0, pensao=0.0, outros_descontos=0.0):
    gaj = arred(vb * 1.4)
    aq_titulo = arred(VR * mult_aq_titulo)
    aq_treinamento = arred(VR * mult_aq_treinamento)

    tributavel = vb + gaj + aq_titulo + aq_treinamento
    # AQ de treinamento não integra a base de contribuição (não leva para aposentadoria)
    base_contribuicao = vb + gaj + aq_titulo

    c_rpps = rpps(base_contribuicao)
    c_funpresp = arred(max(0.0, base_contribuicao - TETO_RGPS) * funpresp_aliquota)
    deducoes = c_rpps + c_funpresp + pensao + dependentes * DEDUCAO_DEPENDENTE
    ir = imposto_renda(tributavel, deducoes)

    bruto = tributavel + AUXILIO_ALIMENTACAO
    descontos = c_rpps + c_funpresp + pensao + ir + outros_descontos
    return {
        "VENCIMENTO": vb,
        "GAJ": gaj,
        "AQ título": aq_titulo,
        "AQ treinamento": aq_treinamento,
        "Auxílio-alimentação": AUXILIO_ALIMENTACAO,
        "RPPS": c_rpps,
        "Funpresp-Jud": c_funpresp,
        "Pensão alimentícia": pensao,
        "Imposto de renda": ir,
        "Outros descontos": outros_descontos,
        "BRUTO": arred(bruto),
        "DESCONTOS": arred(descontos),
        "LÍQUIDO": arred(bruto - descontos),
    }


if __name__ == "__main__":
    # Técnico Judiciário C13, mestrado, 360 h de capacitação, sem pensão nem dependentes
    resultado = contracheque(vb=6116.55, mult_aq_titulo=3.5, mult_aq_treinamento=0.6)
    for rubrica, valor in resultado.items():
        print(f"{rubrica:<22}{valor:>12,.2f}".replace(",", "X").replace(".", ",").replace("X", "."))
