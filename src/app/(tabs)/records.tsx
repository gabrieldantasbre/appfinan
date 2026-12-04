import { Fragment, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { LedgerButton, LedgerField, LedgerScreen, LedgerSelect, useLedgerTheme } from "../../components/ledger-ui";
import { Icon, type IconName } from "../../components/ui";
import { activityAreas, type ActivityArea } from "../../lib/activity";
import { useFinance } from "../../state/FinanceProvider";

const icons: Record<ActivityArea, IconName> = {
  transactions: "receipt-outline", accounts: "wallet-outline", cards: "card-outline", categories: "pricetags-outline",
  agenda: "calendar-outline",
  goals: "flag-outline", investments: "bar-chart-outline", settings: "options-outline", backups: "cloud-outline",
};
const areaOptions = [{ value: "all", label: "Todas as áreas" },
  ...Object.entries(activityAreas).map(([value, label]) => ({ value, label }))];
const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const pageSize = 40;
const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export default function RecordsScreen() {
  const { c, d } = useLedgerTheme();
  const { data } = useFinance();
  const [area, setArea] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const query = normalizeSearch(search.trim());
  const records = useMemo(() => data.activity.filter((record) => (area === "all" || record.area === area) &&
    (!query || normalizeSearch(`${record.title} ${record.detail ?? ""} ${activityAreas[record.area]}`).includes(query)))
    .sort((a, b) => b.at.localeCompare(a.at)), [area, data.activity, query]);
  const visible = records.slice(0, limit).map((record) => ({ ...record, day: dateFormat.format(new Date(record.at)) }));

  return (
    <LedgerScreen>
      <Text accessibilityRole="header" style={d.title}>Registros</Text>
      {data.activity.length > 0 ? (
        <>
          <View style={[d.panel, { gap: 12 }]}>
            <View style={[d.row, { flexWrap: "wrap", alignItems: "flex-start" }]}>
              <View style={[d.grow, { minWidth: 190 }]}>
                <LedgerField label="Buscar registros" placeholder="Busque por ação ou nome" value={search}
                  onChangeText={(value) => { setSearch(value); setLimit(pageSize); }} maxLength={100} returnKeyType="search" />
              </View>
              <View style={[d.grow, { minWidth: 150 }]}>
                <LedgerSelect label="Filtrar por área" value={area} options={areaOptions}
                  onChange={(value) => { setArea(value); setLimit(pageSize); }} />
              </View>
            </View>
            <Text style={d.muted}>{records.length} {records.length === 1 ? "ação encontrada" : "ações encontradas"}</Text>
          </View>
          <View style={[d.panel, { gap: 0 }]}>
            {visible.map((record, index) => (
              <Fragment key={record.id}>
                {(index === 0 || record.day !== visible[index - 1].day) && (
                  <Text accessibilityRole="header" style={[d.heading, { paddingTop: index === 0 ? 0 : 14, paddingBottom: 10 }]}>{record.day}</Text>
                )}
                <View style={[d.row, { borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 13, alignItems: "flex-start" }]}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.softGreen,
                    alignItems: "center", justifyContent: "center" }}>
                    <Icon name={icons[record.area]} color={c.green} size={20} />
                  </View>
                  <View style={[d.grow, { gap: 3 }]}>
                    <Text style={[d.body, { fontWeight: "600" }]}>{record.title}</Text>
                    {record.detail && <Text style={d.body}>{record.detail}</Text>}
                    <Text style={d.muted}>{activityAreas[record.area]}</Text>
                  </View>
                  <Text style={[d.muted, d.number, { paddingTop: 2 }]}>{timeFormat.format(new Date(record.at))}</Text>
                </View>
              </Fragment>
            ))}
            {records.length === 0 && <Text style={d.muted}>Nenhuma ação corresponde à busca.</Text>}
          </View>
          {records.length > limit && <LedgerButton title="Carregar mais" outline onPress={() => setLimit(limit + pageSize)} />}
        </>
      ) : (
        <View style={[d.panel, { alignItems: "center", gap: 8, paddingVertical: 24 }]}>
          <Icon name="time-outline" color={c.green} size={30} />
          <Text style={d.heading}>Nenhuma ação registrada</Text>
          <Text style={[d.muted, { textAlign: "center" }]}>As próximas ações salvas no app aparecerão aqui.</Text>
        </View>
      )}
    </LedgerScreen>
  );
}
