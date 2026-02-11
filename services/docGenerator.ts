
import { Patient, SessionRecord } from '../types';
import { formatDate } from '../utils';

/**
 * Professional HTML-to-Word blob export tailored for parents
 */
export const exportSessionToDoc = (patient: Patient, session: SessionRecord) => {
  const statusColors: Record<string, string> = {
    'Excelente': '#10b981',
    'Bom': '#3b82f6',
    'Regular': '#f59e0b',
    'Atenção': '#f43f5e'
  };

  const statusColor = statusColors[session.evolutionStatus || 'Bom'];

  const header = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'><title>Relatório de Sessão</title>
    <style>
      body { font-family: 'Arial', sans-serif; line-height: 1.6; color: #333; }
      .header { text-align: center; border-bottom: 3px solid #003366; padding-bottom: 20px; margin-bottom: 30px; }
      .title { color: #003366; font-size: 26pt; font-weight: bold; margin: 0; text-transform: uppercase; }
      .subtitle { font-size: 12pt; color: #C5A059; font-weight: bold; margin: 5px 0 0 0; text-transform: uppercase; letter-spacing: 1pt; }
      .section { margin-bottom: 25px; page-break-inside: avoid; }
      .label { font-weight: bold; color: #003366; display: block; margin-bottom: 8px; border-bottom: 1px solid #E6D5B8; text-transform: uppercase; font-size: 10pt; }
      .content { margin-left: 5px; color: #444; padding: 10px 0; font-size: 11pt; }
      .footer { margin-top: 60px; text-align: center; }
      .signature { border-top: 1px solid #C5A059; display: inline-block; padding-top: 10px; width: 300px; color: #003366; }
      .patient-info { background: #f0f4f8; padding: 20px; border-radius: 8px; margin-bottom: 30px; border-left: 5px solid #C5A059; }
      .status-badge { background: ${statusColor}; color: white; padding: 5px 15px; border-radius: 20px; font-weight: bold; display: inline-block; font-size: 10pt; margin-top: 10px; }
      .info-row { margin-bottom: 5px; }
      strong { color: #003366; }
      .parent-note { background: #fffcf0; padding: 15px; border: 1px dashed #C5A059; border-radius: 8px; margin-top: 10px; font-style: italic; }
    </style>
    </head>
    <body>
      <div class='header'>
        <p class='title'>Dra. Sammia Klann</p>
        <p class='subtitle'>Fonoaudiologia Clínica Especializada</p>
      </div>

      <div class='patient-info'>
        <div class='info-row'><strong>Paciente:</strong> ${patient.name}</div>
        <div class='info-row'><strong>Data do Atendimento:</strong> ${formatDate(session.date)} às ${session.time}</div>
        <div class='info-row'><strong>Responsáveis:</strong> ${patient.motherName} e ${patient.fatherName}</div>
        <div class='info-row'><strong>Desempenho Geral nesta Sessão:</strong></div>
        <div class='status-badge'>${(session.evolutionStatus || 'BOM').toUpperCase()}</div>
      </div>

      <div class='section'>
        <span class='label'>RESUMO DAS ATIVIDADES</span>
        <div class='content'>${session.description.replace(/\n/g, '<br>')}</div>
      </div>

      <div class='section'>
        <span class='label'>EVOLUÇÃO E DESEMPENHO</span>
        <div class='parent-note'>
          ${session.evolution.replace(/\n/g, '<br>')}
        </div>
      </div>

      <div class='section'>
        <span class='label'>DESAFIOS ENCONTRADOS</span>
        <div class='content'>${session.difficulties.replace(/\n/g, '<br>')}</div>
      </div>

      <div class='section'>
        <span class='label'>ORIENTAÇÕES PARA A FAMÍLIA</span>
        <div class='content'>${session.orientations.replace(/\n/g, '<br>')}</div>
      </div>

      <div class='section'>
        <span class='label'>PLANEJAMENTO PARA O PRÓXIMO ENCONTRO</span>
        <div class='content'>${session.nextSteps.replace(/\n/g, '<br>')}</div>
      </div>

      <div class='footer'>
        <div class='signature'>
          <strong>DRA. SAMMIA KLANN</strong><br>
          Fonoaudióloga
        </div>
      </div>
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', header], {
    type: 'application/msword'
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Evolucao_${patient.name.split(' ')[0]}_${session.date}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
