import React, { useState, useMemo } from 'react';
import { Check, NewCheckInput } from './types';

// Since jsPDF and its autotable plugin are loaded via CDN, we need to declare them for TypeScript
declare const jspdf: any;

const App: React.FC = () => {
    const today = new Date().toISOString().split('T')[0];
    const [checks, setChecks] = useState<Check[]>([]);
    const [selectedCheckIds, setSelectedCheckIds] = useState<number[]>([]);
    const [newCheck, setNewCheck] = useState<NewCheckInput>({
        value: '',
        depositDate: today,
        dueDate: '',
    });
    const [error, setError] = useState<string>('');

    const DISCOUNT_RATE_PER_MONTH = 0.03;
    const DAYS_IN_MONTH_COMMERCIAL = 30;
    const DAILY_DISCOUNT_RATE = DISCOUNT_RATE_PER_MONTH / DAYS_IN_MONTH_COMMERCIAL;

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setNewCheck(prev => ({ ...prev, [name]: value }));
    };

    const handleAddCheck = () => {
        // Handle Brazilian currency format (e.g., 1.500,50)
        const valueCleaned = newCheck.value.replace(/\./g, '').replace(',', '.');
        const value = parseFloat(valueCleaned);
        
        if (isNaN(value) || value <= 0) {
            setError('O valor do cheque deve ser um número positivo. Use vírgula para centavos.');
            return;
        }

        const depositDate = new Date(newCheck.depositDate + 'T00:00:00');
        const dueDate = new Date(newCheck.dueDate + 'T00:00:00');
        
        if (isNaN(depositDate.getTime()) || isNaN(dueDate.getTime())) {
            setError('Por favor, insira datas válidas.');
            return;
        }

        if (dueDate <= depositDate) {
            setError('A data de vencimento deve ser posterior à data de depósito.');
            return;
        }
        
        setError('');

        const timeDiff = dueDate.getTime() - depositDate.getTime();
        const anticipationDays = Math.ceil(timeDiff / (1000 * 3600 * 24));
        const discount = value * DAILY_DISCOUNT_RATE * anticipationDays;
        const netValue = value - discount;

        const checkToAdd: Check = {
            id: Date.now(),
            value,
            depositDate: newCheck.depositDate,
            dueDate: newCheck.dueDate,
            anticipationDays,
            discount,
            netValue,
        };

        setChecks(prev => [...prev, checkToAdd]);
        setNewCheck({ value: '', depositDate: today, dueDate: '' });
    };
    
    const handleClearChecks = () => {
        setChecks([]);
        setSelectedCheckIds([]);
    };

    const handleDeleteSelectedChecks = () => {
        setChecks(prevChecks => prevChecks.filter(check => !selectedCheckIds.includes(check.id)));
        setSelectedCheckIds([]);
    };

    const handleSelectCheck = (id: number) => {
        setSelectedCheckIds(prevSelected =>
            prevSelected.includes(id)
                ? prevSelected.filter(checkId => checkId !== id)
                : [...prevSelected, id]
        );
    };

    const handleSelectAllChecks = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) {
            setSelectedCheckIds(checks.map(check => check.id));
        } else {
            setSelectedCheckIds([]);
        }
    };

    const totals = useMemo(() => {
        return checks.reduce((acc, check) => {
            acc.gross += check.value;
            acc.discount += check.discount;
            acc.net += check.netValue;
            return acc;
        }, { gross: 0, discount: 0, net: 0 });
    }, [checks]);

    const formatCurrency = (value: number) => {
        return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };

    const formatDate = (dateString: string) => {
        const [year, month, day] = dateString.split('-');
        return `${day}/${month}/${year}`;
    };

    const handleExportPDF = () => {
        if (checks.length === 0) {
            alert("Não há cheques para exportar.");
            return;
        }

        const { jsPDF } = jspdf;
        const doc = new jsPDF();
        
        doc.setFontSize(18);
        doc.text("Relatório de Desconto de Cheques", 14, 22);
        doc.setFontSize(11);
        doc.setTextColor(100);
        doc.text(`Data de Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 14, 30);

        const tableColumn = ["Valor (R$)", "Depósito", "Vencimento", "Dias", "Desconto (R$)", "Líquido (R$)"];
        const tableRows: (string|number)[][] = [];

        checks.forEach(check => {
            const checkData = [
                check.value.toFixed(2).replace('.',','),
                formatDate(check.depositDate),
                formatDate(check.dueDate),
                check.anticipationDays,
                check.discount.toFixed(2).replace('.',','),
                check.netValue.toFixed(2).replace('.',','),
            ];
            tableRows.push(checkData);
        });

        doc.autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 40,
            headStyles: { fillColor: [22, 160, 133] },
            styles: { font: 'helvetica', fontSize: 10 },
            columnStyles: {
                0: { halign: 'right' },
                4: { halign: 'right' },
                5: { halign: 'right' },
            }
        });
        
        let finalY = doc.lastAutoTable.finalY || 10;
        finalY += 10;
        
        doc.setFontSize(12);
        doc.setFont(undefined, 'bold');
        doc.text("Resumo Financeiro", 14, finalY);

        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.text(`Valor Bruto Total: ${formatCurrency(totals.gross)}`, 14, finalY + 7);
        doc.text(`Valor de Desconto Total: ${formatCurrency(totals.discount)}`, 14, finalY + 14);
        doc.setFont(undefined, 'bold');
        doc.text(`Valor Líquido Total: ${formatCurrency(totals.net)}`, 14, finalY + 21);

        doc.save("desconto_cheques.pdf");
    };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center p-4 sm:p-6 lg:p-8">
            <div className="w-full max-w-6xl mx-auto">
                <header className="text-center mb-8">
                    <h1 className="text-4xl font-bold text-gray-800">Calculadora de Desconto de Cheques</h1>
                    <p className="text-md text-gray-600 mt-2">Taxa de 3% ao mês (proporcional por dia).</p>
                </header>

                <main>
                    <div className="bg-white p-6 rounded-xl shadow-md mb-8">
                        <h2 className="text-2xl font-semibold text-gray-700 mb-4">Adicionar Cheque</h2>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                            <div className="md:col-span-1">
                                <label htmlFor="value" className="block text-sm font-medium text-gray-700">Valor do Cheque (R$)</label>
                                <input type="text" inputMode="decimal" name="value" id="value" value={newCheck.value} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm text-gray-900" placeholder="Ex: 1500,50" />
                            </div>
                            <div>
                                <label htmlFor="depositDate" className="block text-sm font-medium text-gray-700">Data de Depósito</label>
                                <input type="date" name="depositDate" id="depositDate" value={newCheck.depositDate} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm text-gray-900" />
                            </div>
                            <div>
                                <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700">Data de Vencimento</label>
                                <input type="date" name="dueDate" id="dueDate" value={newCheck.dueDate} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm text-gray-900" />
                            </div>
                            <button onClick={handleAddCheck} className="w-full bg-teal-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 transition duration-150 ease-in-out">
                                Adicionar
                            </button>
                        </div>
                        {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
                    </div>
                    
                    <div className="bg-white p-6 rounded-xl shadow-md">
                        <h2 className="text-2xl font-semibold text-gray-700 mb-4">Cheques Adicionados</h2>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3">
                                             <input
                                                type="checkbox"
                                                className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                                                checked={checks.length > 0 && selectedCheckIds.length === checks.length}
                                                onChange={handleSelectAllChecks}
                                                aria-label="Selecionar todos os cheques"
                                            />
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Valor do Cheque</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Data de Depósito</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Data de Vencimento</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Dias Antecipados</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Desconto</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Valor Líquido</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {checks.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-6 py-4 text-center text-gray-500">Nenhum cheque adicionado ainda.</td>
                                        </tr>
                                    ) : (
                                        checks.map(check => (
                                            <tr key={check.id} className={selectedCheckIds.includes(check.id) ? 'bg-teal-50' : ''}>
                                                <td className="px-4 py-4 whitespace-nowrap">
                                                    <input
                                                        type="checkbox"
                                                        className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                                                        checked={selectedCheckIds.includes(check.id)}
                                                        onChange={() => handleSelectCheck(check.id)}
                                                        aria-label={`Selecionar cheque no valor de ${formatCurrency(check.value)}`}
                                                    />
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{formatCurrency(check.value)}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(check.depositDate)}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(check.dueDate)}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-center">{check.anticipationDays}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600 text-right">{formatCurrency(check.discount)}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600 font-semibold text-right">{formatCurrency(check.netValue)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                {checks.length > 0 && (
                                    <tfoot className="bg-gray-100">
                                        <tr>
                                            <td className="px-6 py-3 text-left text-sm font-bold text-gray-700 uppercase" colSpan={5}>Totais</td>
                                            <td className="px-6 py-3 text-right text-sm font-bold text-red-700">{formatCurrency(totals.discount)}</td>
                                            <td className="px-6 py-3 text-right text-sm font-bold text-green-700">{formatCurrency(totals.net)}</td>
                                        </tr>
                                         <tr>
                                            <td className="px-6 py-1 text-left text-xs font-semibold text-gray-600 uppercase" colSpan={5}>Valor Bruto Total</td>
                                            <td className="px-6 py-1 text-right text-sm font-bold text-gray-800" colSpan={2}>{formatCurrency(totals.gross)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                         {checks.length > 0 && (
                             <div className="mt-6 flex flex-col sm:flex-row justify-end space-y-2 sm:space-y-0 sm:space-x-4">
                                {selectedCheckIds.length > 0 && (
                                     <button onClick={handleDeleteSelectedChecks} className="bg-yellow-500 text-white font-semibold py-2 px-4 rounded-md hover:bg-yellow-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-400 transition duration-150 ease-in-out">
                                        Apagar Selecionados ({selectedCheckIds.length})
                                    </button>
                                )}
                                <button onClick={handleClearChecks} className="bg-red-500 text-white font-semibold py-2 px-4 rounded-md hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-400 transition duration-150 ease-in-out">
                                    Limpar Tudo
                                </button>
                                <button onClick={handleExportPDF} className="bg-blue-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition duration-150 ease-in-out">
                                    Exportar para PDF
                                </button>
                             </div>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
};

export default App;
