import {
  Children,
  Fragment,
  isValidElement,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { iconSize, multilineMinHeight } from "../../config/layout";
import { Icon } from "./icon";
import { continuous, fontFamily, Money, rounded, Text } from "./text";

export function Section({
  title,
  action,
  children,
}: PropsWithChildren<{ title?: string; action?: ReactNode }>) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View className="gap-2">
      {(title || action) && (
        <View className="min-h-6 flex-row items-center justify-between px-4">
          <Text
            accessibilityRole="header"
            className="text-secondary font-semibold text-muted"
          >
            {title}
          </Text>
          {action}
        </View>
      )}
      <View className="overflow-hidden rounded-card bg-surface" style={continuous}>
        {rows.map((row, index) => (
          <Fragment key={isValidElement(row) ? row.key : index}>
            {index > 0 && (
              <View
                className="ml-4 bg-border"
                style={{ height: StyleSheet.hairlineWidth }}
              />
            )}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

export function Row({
  title,
  value,
  tone = "muted",
  leading,
  trailing,
  onPress,
  selected,
  chevron = false,
  destructive = false,
  disabled = false,
  struck = false,
}: {
  title: string;
  value?: string;
  tone?: "foreground" | "success" | "muted";
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  /** Shows a checkmark when true and reserves its space when false. */
  selected?: boolean;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  struck?: boolean;
}) {
  const content = (
    <>
      {leading}
      <Text
        numberOfLines={1}
        className={`shrink grow text-body ${destructive ? "text-danger" : struck ? "text-muted line-through" : "text-foreground"}`}
      >
        {title}
      </Text>
      {value !== undefined && (
        <Money
          selectable={!onPress}
          numberOfLines={1}
          className={`shrink-0 text-body ${struck ? "text-muted line-through" : tone === "success" ? "text-success" : tone === "foreground" ? "text-foreground" : "text-muted"}`}
        >
          {value}
        </Money>
      )}
      {trailing}
      {selected !== undefined && (
        <View style={{ opacity: selected ? 1 : 0 }}>
          <Icon name="checkmark" color="accent" weight="semibold" />
        </View>
      )}
      {chevron && (
        <Icon name="chevron.right" size={iconSize.sm} color="muted" weight="semibold" />
      )}
    </>
  );
  const layout = "min-h-[52px] flex-row items-center gap-3 px-4 py-2";
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      className={`${layout} active:bg-fill disabled:opacity-40`}
    >
      {content}
    </Pressable>
  ) : (
    <View className={layout}>{content}</View>
  );
}

/** A text field inside a Section. With a label, the value aligns right. */
export function InputRow({
  label,
  leading,
  style,
  multiline,
  ...props
}: TextInputProps & { label?: string; leading?: ReactNode }) {
  return (
    <View className="min-h-[52px] flex-row items-center gap-3 px-4">
      {leading}
      {label !== undefined && (
        <Text numberOfLines={1} className="shrink text-body text-foreground">
          {label}
        </Text>
      )}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        multiline={multiline}
        className={`min-w-20 grow py-3.5 text-body text-foreground ${label !== undefined ? "text-right" : ""}`}
        style={[
          props.keyboardType === "decimal-pad" ? rounded : { fontFamily },
          multiline ? { minHeight: multilineMinHeight, textAlignVertical: "top" } : null,
          style,
        ]}
        {...props}
      />
    </View>
  );
}
