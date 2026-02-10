
export const calculateAge = (dobString: string): string => {
  const dob = new Date(dobString);
  const today = new Date();
  
  let years = today.getFullYear() - dob.getFullYear();
  let months = today.getMonth() - dob.getMonth();
  
  if (months < 0 || (months === 0 && today.getDate() < dob.getDate())) {
    years--;
    months = (months + 12) % 12;
  }
  
  if (years === 0) {
    return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  
  return `${years} ${years === 1 ? 'ano' : 'anos'}`;
};

export const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString('pt-BR');
};

export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
};

export const saveToStorage = (key: string, data: any) => {
  localStorage.setItem(`fono_app_${key}`, JSON.stringify(data));
};

export const getFromStorage = (key: string, defaultValue: any) => {
  const saved = localStorage.getItem(`fono_app_${key}`);
  return saved ? JSON.parse(saved) : defaultValue;
};
